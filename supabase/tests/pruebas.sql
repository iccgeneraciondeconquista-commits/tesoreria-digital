-- Pruebas del esquema. Cada bloque falla con un error si una regla no se cumple.
-- Se ejecutan en un PostgreSQL local con supabase/tests/stub_supabase.sql cargado antes.
\set ON_ERROR_STOP on

-- Usuarios: el primero queda como administrador.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'admin@iglesia.test'),
  ('00000000-0000-0000-0000-000000000002', 'tesorero@iglesia.test'),
  ('00000000-0000-0000-0000-000000000003', 'lider.jovenes@iglesia.test'),
  ('00000000-0000-0000-0000-000000000004', 'pastor@iglesia.test');

do $$ begin
  assert (select rol from public.perfiles where email = 'admin@iglesia.test') = 'admin', 'primer usuario debe ser admin';
  assert (select rol from public.perfiles where email = 'lider.jovenes@iglesia.test') = 'lider', 'los demás entran como líder';
end $$;

-- Funciones para simular la sesión de cada usuario.
create or replace function pg_temp.como(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
end $$;

-- 1) El admin asigna roles, crea departamentos y asigna al líder.
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
update public.perfiles set rol = 'tesorero' where email = 'tesorero@iglesia.test';
update public.perfiles set rol = 'pastor' where email = 'pastor@iglesia.test';
insert into public.departamentos (nombre) values ('Jóvenes'), ('Niños'), ('Alabanza');
insert into public.usuario_departamento (usuario_id, departamento_id)
  select '00000000-0000-0000-0000-000000000003', id from public.departamentos where nombre = 'Jóvenes';

reset role;

-- 2) El tesorero registra saldos iniciales, ingresos y gastos.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
select public.registrar_movimiento(1, 'saldo_inicial', 1500000, date '2027-01-01', 'Saldo inicial 2027');
select public.registrar_movimiento(2, 'saldo_inicial', 800000, date '2027-01-01', 'Saldo inicial 2027');
select public.registrar_movimiento(1, 'ingreso', 600000, date '2027-01-10', 'Ofrenda especial jóvenes',
  (select id from public.categorias where nombre = 'Ofrenda'));
select public.registrar_movimiento(1, 'gasto', 450000, date '2027-01-12', 'Refrigerios retiro',
  (select id from public.categorias where nombre = 'Alimentación y refrigerios'));

do $$ begin
  assert (select disponible from public.v_saldos where departamento_id = 1) = 1650000,
    'saldo Jóvenes debe ser 1.500.000 + 600.000 - 450.000 = 1.650.000';
end $$;

-- 3) No se permite saldo negativo sin autorización.
do $$ begin
  begin
    perform public.registrar_movimiento(1, 'gasto', 2000000, date '2027-01-15', 'Gasto grande');
    raise exception 'FALLO: permitió sobregiro sin autorización';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
    assert sqlerrm like 'Saldo insuficiente%', 'mensaje inesperado: ' || sqlerrm;
  end;
end $$;
-- Con autorización sí, y queda registrado quién autorizó.
select public.registrar_movimiento(1, 'gasto', 2000000, date '2027-01-15', 'Campamento (urgente)', null, 'Pastor Juan, acta 03');
do $$ begin
  assert (select disponible from public.v_saldos where departamento_id = 1) = -350000, 'saldo tras sobregiro autorizado';
  assert (select sobregiro_autorizado_por from public.movimientos where descripcion = 'Campamento (urgente)') = 'Pastor Juan, acta 03';
end $$;

-- 4) Los movimientos no se editan ni se borran, ni siquiera directamente.
reset role;
do $$ begin
  begin
    update public.movimientos set monto = 1 where id = 1;
    raise exception 'FALLO: se pudo editar un movimiento';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
  begin
    delete from public.movimientos where id = 1;
    raise exception 'FALLO: se pudo borrar un movimiento';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
set role authenticated;
do $$ begin
  begin
    insert into public.movimientos (departamento_id, tipo, naturaleza, monto, fecha, descripcion, creado_por)
    values (1, 'ingreso', 'entrada', 999, current_date, 'directo', auth.uid());
    raise exception 'FALLO: se pudo insertar sin pasar por la función';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;

-- 5) Anulación con reverso: el saldo vuelve y el original queda marcado.
do $$ begin
  begin
    perform public.anular_movimiento((select id from public.movimientos where descripcion = 'Campamento (urgente)'), 'tesorero intenta', date '2027-01-16');
    raise exception 'FALLO: el tesorero anuló';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000001'); -- solo el administrador anula
select public.anular_movimiento(
  (select id from public.movimientos where descripcion = 'Campamento (urgente)'), 'Se registró en el departamento equivocado', date '2027-01-16');
do $$ begin
  assert (select disponible from public.v_saldos where departamento_id = 1) = 1650000, 'saldo tras anular';
  assert (select anulado_por is not null from public.movimientos where descripcion = 'Campamento (urgente)'), 'original marcado';
  begin
    perform public.anular_movimiento((select id from public.movimientos where descripcion = 'Campamento (urgente)'), 'otra vez');
    raise exception 'FALLO: se anuló dos veces';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000002');

-- 6) Traslado entre departamentos: la suma total no cambia.
do $$
declare total_antes numeric := (select sum(disponible) from public.v_saldos);
begin
  perform public.registrar_traslado(1, 3, 300000, date '2027-01-20', 'Apoyo a Alabanza');
  assert (select sum(disponible) from public.v_saldos) = total_antes, 'traslado alteró el total';
  assert (select disponible from public.v_saldos where departamento_id = 3) = 300000, 'destino recibió';
end $$;

-- 7) Cierre de mes: congela saldos y bloquea nuevos movimientos en enero.
select public.cerrar_mes(2027, 1);
do $$ begin
  assert (select saldo_final from public.cierres where anio = 2027 and mes = 1 and departamento_id = 1) = 1350000, 'cierre Jóvenes';
  begin
    perform public.registrar_movimiento(1, 'ingreso', 1000, date '2027-01-31', 'tarde');
    raise exception 'FALLO: se registró en un mes cerrado';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
  -- febrero sí acepta
  perform public.registrar_movimiento(1, 'ingreso', 1000, date '2027-02-01', 'febrero');
  -- el tesorero no puede reabrir
  begin
    perform public.reabrir_mes(2027, 1, 'quiero');
    raise exception 'FALLO: el tesorero reabrió el mes';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;

-- 8) El líder solo ve su departamento.
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  assert (select count(*) from public.v_saldos) = 1, 'líder debe ver solo 1 departamento';
  assert (select count(*) from public.movimientos where departamento_id <> 1) = 0, 'líder ve movimientos ajenos';
  assert (select count(*) from public.perfiles) = 1, 'líder solo ve su perfil';
  assert (select count(*) from public.auditoria) = 0, 'líder no ve auditoría';
  begin
    perform public.registrar_movimiento(2, 'gasto', 1000, date '2027-02-02', 'líder intenta en otro departamento');
    raise exception 'FALLO: el líder registró en un departamento ajeno';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
  begin
    update public.perfiles set rol = 'admin' where id = auth.uid();
    if (select rol from public.perfiles where id = auth.uid()) = 'admin' then
      raise exception 'FALLO: el líder se subió de rol';
    end if;
  end;
end $$;
reset role;

-- 9) El pastor puede reabrir, con motivo, y queda en la auditoría.
select pg_temp.como('00000000-0000-0000-0000-000000000004');
set role authenticated;
select public.reabrir_mes(2027, 1, 'Faltó registrar una ofrenda del 31');
do $$ begin
  assert (select estado from public.periodos where anio = 2027 and mes = 1) = 'abierto';
  assert exists (select 1 from public.auditoria where accion = 'reapertura'), 'reapertura auditada';
end $$;
reset role;

-- 10) La auditoría registra quién hizo cada cosa y no se puede alterar.
do $$ begin
  assert (select count(*) from public.auditoria where tabla = 'movimientos' and usuario_id = '00000000-0000-0000-0000-000000000002') >= 8,
    'auditoría incompleta';
  begin
    delete from public.auditoria;
    raise exception 'FALLO: se borró la auditoría';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;

-- 11) El admin crea y elimina usuarios; los demás no pueden.
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v uuid;
begin
  v := public.admin_crear_usuario('Nuevo.Lider@iglesia.test', 'clave-segura-1', 'Nuevo Líder', 'lider', 1);
  assert (select rol from public.perfiles where id = v) = 'lider', 'rol asignado';
  assert (select nombre from public.perfiles where id = v) = 'Nuevo Líder', 'nombre asignado';
  assert exists (select 1 from public.usuario_departamento where usuario_id = v and departamento_id = 1), 'departamento asignado';
  begin
    perform public.admin_crear_usuario('nuevo.lider@iglesia.test', 'clave-segura-1', 'Otro', 'lider');
    raise exception 'FALLO: correo duplicado';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  perform public.admin_eliminar_usuario(v);
  assert not exists (select 1 from public.perfiles where id = v), 'perfil eliminado';
  begin
    perform public.admin_eliminar_usuario('00000000-0000-0000-0000-000000000002');
    raise exception 'FALLO: se eliminó un usuario con historial';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  assert exists (select 1 from public.perfiles where id = '00000000-0000-0000-0000-000000000002'), 'tesorero sigue';
  begin
    perform public.admin_eliminar_usuario('00000000-0000-0000-0000-000000000001');
    raise exception 'FALLO: el admin se eliminó a sí mismo';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$ begin
  begin
    perform public.admin_crear_usuario('x@iglesia.test', 'clave-segura-1', 'X', 'admin');
    raise exception 'FALLO: el tesorero creó un usuario';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;
-- 12) Todos registran: el administrador, el pastor y el líder (en su departamento).
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
insert into public.departamentos (nombre) values ('Misiones');
do $$
declare d bigint := (select id from public.departamentos where nombre = 'Misiones');
begin
  perform public.registrar_movimiento(d, 'saldo_inicial', 50000, date '2027-06-01', 'saldo inicial admin');
  assert public.saldo_departamento(d) = 50000, 'el admin registró el saldo';
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000004');
set role authenticated;
select public.registrar_movimiento((select id from public.departamentos where nombre = 'Misiones'), 'ingreso', 1000, date '2027-06-05', 'ofrenda pastor');
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  perform public.registrar_movimiento(1, 'ingreso', 2000, date '2027-06-06', 'ofrenda líder');
  assert exists (select 1 from public.movimientos where descripcion = 'ofrenda líder'), 'el líder registró en su departamento';
  begin
    perform public.cerrar_mes(2027, 2);
    raise exception 'FALLO: el líder cerró el mes';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;

-- 13) Contraseñas: el usuario creado por el admin debe cambiarla; el admin la restablece.
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v uuid;
begin
  v := public.admin_crear_usuario('clave@iglesia.test', 'temporal-123', 'Clave', 'auditor');
  assert (select debe_cambiar_clave from public.perfiles where id = v), 'debe cambiar la temporal';
  perform set_config('request.jwt.claim.sub', v::text, false);
  perform public.clave_cambiada();
  assert not (select debe_cambiar_clave from public.perfiles where id = v), 'marcada como cambiada';
  begin
    perform public.admin_restablecer_clave(v, 'otra-clave-1');
    raise exception 'FALLO: un auditor restableció una clave';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
  perform public.admin_restablecer_clave(v, 'otra-clave-1');
  assert (select debe_cambiar_clave from public.perfiles where id = v), 'tras restablecer debe cambiarla';
end $$;
reset role;

-- 14) Lo eliminado no aparece en entradas ni salidas del saldo.
do $$
declare d bigint := (select id from public.departamentos where nombre = 'Misiones');
declare e numeric := (select entradas from public.v_saldos where departamento_id = d);
declare disp numeric := (select disponible from public.v_saldos where departamento_id = d);
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
  perform public.anular_movimiento((select id from public.movimientos where descripcion = 'ofrenda pastor'), 'error de digitación', date '2027-06-07');
  assert (select entradas from public.v_saldos where departamento_id = d) = e - 1000, 'entradas sin lo eliminado';
  assert (select salidas from public.v_saldos where departamento_id = d) = 0, 'el reverso no suma a salidas';
  assert (select disponible from public.v_saldos where departamento_id = d) = disp - 1000, 'disponible correcto';
end $$;

-- 15) Departamentos inactivos no aceptan movimientos; eliminar borra u oculta.
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
insert into public.departamentos (nombre) values ('Temporal'), ('Viejo');
do $$
declare t bigint := (select id from public.departamentos where nombre = 'Temporal');
declare v bigint := (select id from public.departamentos where nombre = 'Viejo');
begin
  perform public.registrar_movimiento(v, 'ingreso', 5000, date '2027-06-08', 'algo');
  update public.departamentos set activo = false where id = v;
  begin
    perform public.registrar_movimiento(v, 'ingreso', 5000, date '2027-06-08', 'en inactivo');
    raise exception 'FALLO: registró en departamento inactivo';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  begin
    perform public.registrar_traslado(1, v, 100, date '2027-06-08', 'traslado a inactivo');
    raise exception 'FALLO: trasladó a departamento inactivo';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  assert public.admin_eliminar_departamento(t) = 'borrado', 'sin historial se borra';
  assert not exists (select 1 from public.departamentos where id = t), 'borrado';
  assert public.admin_eliminar_departamento(v) = 'ocultado', 'con historial se oculta';
  assert (select eliminado from public.departamentos where id = v), 'marcado eliminado';
  insert into public.departamentos (nombre) values ('Viejo');
end $$;
reset role;

-- 16) Caja y banco: cada movimiento indica la cuenta; traslados entre cuentas y conciliación.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
insert into public.cuentas (nombre, tipo) values ('Bancolombia ahorros', 'banco');
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare banco bigint := (select id from public.cuentas where nombre = 'Bancolombia ahorros');
declare m bigint; declare tr bigint; declare c bigint;
begin
  m := public.registrar_movimiento_cuenta(2, 'ingreso', 300000, date '2027-06-10', 'ofrenda en efectivo', caja);
  assert (select cuenta_id from public.movimientos where id = m) = caja, 'el ingreso queda en caja';
  perform public.registrar_movimiento_cuenta(2, 'gasto', 50000, date '2027-06-11', 'pago con transferencia', banco);
  assert public.saldo_cuenta(caja) = 300000, 'caja 300.000';
  assert public.saldo_cuenta(banco) = -50000, 'banco -50.000';
  tr := public.registrar_traslado_cuenta(caja, banco, 200000, date '2027-06-12', 'consignación');
  assert (select saldo from public.v_cuentas where id = caja) = 100000, 'caja tras consignar';
  assert (select saldo from public.v_cuentas where id = banco) = 150000, 'banco tras consignar';
  assert public.saldo_cuenta(banco, date '2027-06-11') = -50000, 'saldo a una fecha';
  c := public.conciliar_cuenta(banco, date '2027-06-30', 140000, 'cobro bancario');
  assert (select diferencia from public.conciliaciones where id = c) = -10000, 'diferencia del extracto';
  -- registrar sin cuenta en la siguiente llamada no hereda la anterior
  m := public.registrar_movimiento(2, 'ingreso', 1000, date '2027-06-12', 'sin cuenta');
  assert (select cuenta_id from public.movimientos where id = m) is null, 'sin cuenta';
  begin
    update public.traslados_cuenta set monto = 1 where id = tr;
    raise exception 'FALLO: modificó un traslado';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  begin
    perform public.anular_traslado_cuenta(tr, 'error');
    raise exception 'FALLO: el tesorero eliminó un traslado';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;
-- el líder no ve traslados ni puede conciliar
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  assert (select count(*) from public.traslados_cuenta) = 0, 'líder no ve traslados';
  assert public.saldo_cuenta(1) is null, 'líder no ve saldos de cuentas';
  begin
    perform public.conciliar_cuenta(1, date '2027-06-30', 0);
    raise exception 'FALLO: el líder concilió';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;
-- el admin elimina el traslado y la reversa de un movimiento conserva la cuenta
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare m bigint := (select id from public.movimientos where descripcion = 'ofrenda en efectivo');
begin
  perform public.anular_traslado_cuenta((select id from public.traslados_cuenta limit 1), 'error de digitación');
  assert public.saldo_cuenta(caja) = 300000, 'traslado eliminado ya no cuenta';
  perform public.anular_movimiento(m, 'error', date '2027-06-13');
  assert (select cuenta_id from public.movimientos where reverso_de = m) = caja, 'reverso con la misma cuenta';
  assert public.saldo_cuenta(caja) = 0, 'movimiento eliminado ya no cuenta';
end $$;
reset role;

-- 17) El administrador también reabre un mes cerrado; el tesorero no.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
select public.cerrar_mes(2027, 1);
do $$ begin
  begin
    perform public.reabrir_mes(2027, 1, 'prueba');
    raise exception 'FALLO: el tesorero reabrió';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
select public.reabrir_mes(2027, 1, 'faltó un gasto');
do $$ begin
  assert (select estado from public.periodos where anio = 2027 and mes = 1) = 'abierto', 'admin reabrió';
end $$;
reset role;

-- 18) El administrador elimina un cierre hecho por error; el pastor no.
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
select public.cerrar_mes(2027, 1);
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000004');
set role authenticated;
do $$ begin
  begin
    perform public.eliminar_cierre(2027, 1, 'prueba');
    raise exception 'FALLO: el pastor eliminó un cierre';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  assert (select count(*) from public.cierres where anio = 2027 and mes = 1) > 0, 'hay cierre';
  perform public.eliminar_cierre(2027, 1, 'se cerró por error');
  assert (select count(*) from public.cierres where anio = 2027 and mes = 1) = 0, 'cierre borrado';
  assert (select estado from public.periodos where anio = 2027 and mes = 1) = 'abierto', 'mes abierto';
  assert exists (select 1 from public.auditoria where accion = 'eliminacion_cierre'), 'auditado';
end $$;
reset role;

-- 19) Importar desde Excel: todo o nada, con el número de fila en el error.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare antes int := (select count(*) from public.movimientos);
begin
  begin
    perform public.importar_movimientos(jsonb_build_array(
      jsonb_build_object('fila', 2, 'departamento_id', 2, 'tipo', 'ingreso', 'monto', 1000, 'fecha', '2027-06-20', 'descripcion', 'ok', 'cuenta_id', caja),
      jsonb_build_object('fila', 3, 'departamento_id', 2, 'tipo', 'gasto', 'monto', 999999999, 'fecha', '2027-06-20', 'descripcion', 'sobregiro', 'cuenta_id', caja)));
    raise exception 'FALLO: importó con sobregiro';
  exception when others then
    if sqlerrm like 'FALLO%' then raise; end if;
    assert sqlerrm like 'Fila 3:%', 'el error dice la fila: ' || sqlerrm;
  end;
  assert (select count(*) from public.movimientos) = antes, 'no guardó nada';
  assert public.importar_movimientos(jsonb_build_array(
    jsonb_build_object('fila', 2, 'departamento_id', 2, 'tipo', 'ingreso', 'monto', 1000, 'fecha', '2027-06-20', 'descripcion', 'a', 'cuenta_id', caja),
    jsonb_build_object('fila', 3, 'departamento_id', 2, 'tipo', 'gasto', 'monto', 500, 'fecha', '2027-06-20', 'descripcion', 'b', 'cuenta_id', caja))) = 2, 'importó 2';
  assert (select count(*) from public.movimientos where cuenta_id = caja and descripcion in ('a', 'b')) = 2, 'con su cuenta';
end $$;
reset role;

-- 20) Ofrendas por culto, beneficiario y ajustes.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare banco bigint := (select id from public.cuentas where nombre = 'Bancolombia ahorros');
declare r bigint; declare m bigint;
begin
  r := public.registrar_recaudo(2, date '2027-06-21', 'Domingo mañana', 'Diezmos', 300000, caja, 120000, banco, 'Ana', 'Luis', null, 'Hno. Pedro', '1.234.567');
  assert (select efectivo + transferencias from public.v_recaudos where id = r) = 420000, 'total del culto';
  assert (select cuenta_id from public.movimientos where id = (select mov_transferencias from public.recaudos where id = r)) = banco, 'transferencias al banco';
  assert (select c.nombre from public.movimientos mv join public.categorias c on c.id = mv.categoria_id
          where mv.id = (select mov_efectivo from public.recaudos where id = r)) = 'Diezmos', 'categoría diezmos';
  m := public.registrar_movimiento_cuenta(2, 'gasto', 10000, date '2027-06-21', 'almuerzo', caja, null, null, 'Restaurante El Sabor');
  assert (select beneficiario from public.movimientos where id = m) = 'Restaurante El Sabor', 'beneficiario';
  m := public.registrar_movimiento_cuenta(2, 'gasto', 10000, date '2027-06-21', 'otro', caja);
  assert (select beneficiario from public.movimientos where id = m) is null, 'no hereda beneficiario';
  update public.ajustes set valor = 50000 where clave = 'alerta_saldo_bajo';
  assert (select valor from public.ajustes where clave = 'alerta_saldo_bajo') = 50000, 'tesorero cambia ajuste';
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r bigint := (select id from public.recaudos limit 1);
begin
  perform public.anular_movimiento((select mov_efectivo from public.recaudos where id = r), 'error', date '2027-06-22');
  assert (select efectivo from public.v_recaudos where id = r) = 0, 'efectivo eliminado no cuenta';
  assert (select transferencias from public.v_recaudos where id = r) = 120000, 'transferencias siguen';
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  update public.ajustes set valor = 1 where clave = 'alerta_gasto_alto';
  assert (select valor from public.ajustes where clave = 'alerta_gasto_alto') = 1000000, 'líder no cambia ajustes';
  assert (select count(*) from public.recaudos) = 0, 'líder no ve recaudos de otros';
end $$;
reset role;

-- 21) Diezmo por persona: se anota quién lo da, sin contadores.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare r bigint;
begin
  r := public.registrar_recaudo(2, date '2027-06-23', 'Domingo mañana', 'Diezmos', 50000, caja, 0, null, p_aportante => 'Hna. Marta', p_documento => '52.111.222');
  assert (select aportante_documento from public.recaudos where id = r) = '52111222', 'cédula limpia';
  assert (select aportante from public.v_recaudos where id = r) = 'Hna. Marta', 'aportante';
  assert (select descripcion from public.movimientos where id = (select mov_efectivo from public.recaudos where id = r)) like 'Diezmo de Hna. Marta%', 'descripción';
  begin
    perform public.registrar_recaudo(2, date '2027-06-23', 'Domingo mañana', 'Diezmos', 50000, caja, 0, null, p_aportante => 'Sin cédula');
    raise exception 'FALLO: diezmo sin cédula';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  begin
    perform public.registrar_recaudo(2, date '2027-06-23', 'Domingo mañana', 'Ofrenda', 50000, caja, 0, null);
    raise exception 'FALLO: ofrenda sin quién contó';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
end $$;
reset role;


-- 22. Código de verificación de comprobantes
do $$
declare m bigint; c text; n int;
begin
  select id into m from public.movimientos where tipo <> 'reverso' order by id limit 1;
  c := public._codigo_movimiento(m);
  assert c ~ '^[0-9A-F]{5}-[0-9A-F]{5}$', 'formato del código';
  select count(*) into n from public.verificar_comprobante('XX-' || m, c);
  assert n = 0, 'prefijo equivocado no verifica';
  select count(*) into n from public.verificar_comprobante(lpad(m::text, 6, '0'), lower(c));
  assert n = 1, 'código correcto verifica';
  select count(*) into n from public.verificar_comprobante(m::text, 'AAAAA-BBBBB');
  assert n = 0, 'código falso no verifica';
  raise notice 'Prueba 22 OK';
end $$;
-- 23. Lista de diezmantes: se guarda la persona al registrar y no se repite.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare r bigint;
begin
  assert (select count(*) from public.diezmantes where documento = '52111222') = 1, 'diezmante creado';
  r := public.registrar_recaudo(2, date '2027-06-30', 'Domingo mañana', 'Diezmos', 70000, caja, 0, null, p_aportante => 'Marta Ruiz', p_documento => '52111222');
  assert (select count(*) from public.diezmantes where documento = '52111222') = 1, 'no se duplica';
  assert (select diezmante_id from public.recaudos where id = r) = (select id from public.diezmantes where documento = '52111222'), 'recaudo enlazado';
  insert into public.diezmantes (nombre, documento, telefono) values ('Juan Pérez', '80123456', '3001234567');
  update public.diezmantes set telefono = '3109876543' where documento = '80123456';
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
do $$
begin
  assert (select count(*) from public.diezmantes) = 0, 'el líder no ve las cédulas';
end $$;
reset role;

-- 24. Datos de la iglesia: el tesorero los edita, el líder solo los ve.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
update public.datos_iglesia set valor = '900.123.456-7' where clave = 'nit';
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
update public.datos_iglesia set valor = 'X' where clave = 'nit';
do $$ begin
  assert (select valor from public.datos_iglesia where clave = 'nit') = '900.123.456-7', 'el líder no puede cambiar el NIT';
end $$;
reset role;

-- 25. Retención en la fuente y proveedores (terceros)
do $$ begin
  assert public.calcular_dv('900716982') = 6, 'DV de La Ceiba';
  assert public.calcular_dv('800197268') = 4, 'DV de la DIAN';
end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare m1 bigint; m2 bigint; m3 bigint;
begin
  perform public.registrar_movimiento_cuenta(2, 'ingreso', 5000000, date '2027-07-01', 'Ofrenda para pruebas', caja);
  -- Servicio de 1.000.000 a una empresa nueva: base 2 UVT, 4 % → 40.000
  m1 := public.registrar_movimiento_cuenta(2, 'gasto', 1000000, date '2027-07-02', 'Mantenimiento del sonido', caja,
    p_beneficiario => 'Sonido Total SAS', p_tercero_documento => '900.123.456', p_retencion => 'servicios');
  assert (select retencion_valor from public.movimientos where id = m1) = 40000, 'retención servicios 4 %';
  assert (select tipo_documento from public.terceros where documento = '900123456') = 'NIT', 'tercero creado como NIT';
  assert (select dv from public.terceros where documento = '900123456') = public.calcular_dv('900123456'), 'DV calculado';
  -- Compra pequeña: no supera 10 UVT → sin retención pero con el concepto
  m2 := public.registrar_movimiento_cuenta(2, 'gasto', 100000, date '2027-07-02', 'Cables', caja,
    p_tercero_documento => '900123456', p_retencion => 'compras');
  assert (select retencion_valor from public.movimientos where id = m2) = 0, 'compra bajo la base no retiene';
  assert (select beneficiario from public.movimientos where id = m2) = 'Sonido Total SAS', 'toma el nombre del tercero';
  -- Persona no declarante: tarifa mayor
  update public.terceros set declarante = false where documento = '900123456';
  m3 := public.registrar_movimiento_cuenta(2, 'gasto', 1000000, date '2027-07-03', 'Otro servicio', caja,
    p_tercero_documento => '900123456', p_retencion => 'servicios');
  assert (select retencion_valor from public.movimientos where id = m3) = 60000, 'no declarante 6 %';
  begin
    perform public.registrar_movimiento_cuenta(2, 'gasto', 500000, date '2027-07-03', 'Sin NIT', caja, p_retencion => 'servicios');
    raise exception 'FALLO: retención sin NIT';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  begin
    perform public.registrar_movimiento_cuenta(2, 'ingreso', 500000, date '2027-07-03', 'Ingreso', caja,
      p_tercero_documento => '900123456', p_retencion => 'servicios');
    raise exception 'FALLO: retención en un ingreso';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  -- La importación (9 datos) sigue funcionando
  perform public.registrar_movimiento_cuenta(2, 'gasto', 1000, date '2027-07-03', 'Sin tercero', caja, null, null, 'Tienda');
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  update public.conceptos_retencion set tarifa_declarante = 50 where clave = 'servicios';
  assert (select tarifa_declarante from public.conceptos_retencion where clave = 'servicios') = 4, 'el líder no cambia tarifas';
end $$;
reset role;

-- 26. Arqueo de caja y campañas
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare a bigint; c bigint;
begin
  a := public.registrar_arqueo(caja, '{"50000": 2, "1000": 3, "500": 4}'::jsonb, 'Arqueo de prueba');
  assert (select contado from public.arqueos where id = a) = 105000, 'suma del arqueo';
  assert (select esperado from public.arqueos where id = a) = public.saldo_cuenta(caja), 'compara con el saldo';
  begin
    perform public.registrar_arqueo(caja, '{"abc": 1}'::jsonb);
    raise exception 'FALLO: denominación inválida';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  insert into public.campanas (nombre, meta, departamento_id, desde) values ('Construcción', 5000000, 2, date '2027-07-01') returning id into c;
  perform public.registrar_movimiento_cuenta(2, 'ingreso', 300000, date '2027-07-04', 'Ofrenda construcción', caja);
  assert (select recogido from public.v_campanas where id = c) >= 300000, 'la campaña suma los ingresos';
end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
begin
  begin
    perform public.registrar_arqueo(caja, '{"1000": 1}'::jsonb);
    raise exception 'FALLO: el líder hizo arqueo';
  exception when others then if sqlerrm like 'FALLO%' then raise; end if;
  end;
  assert (select count(*) from public.arqueos) = 0, 'el líder no ve arqueos';
end $$;
reset role;

-- 27. Retención según declarante o no (0019)
select pg_temp.como('00000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare caja bigint := (select id from public.cuentas where tipo = 'efectivo');
declare m bigint;
begin
  -- Persona nueva NO declarante con honorarios: 11 %
  m := public.registrar_movimiento_cuenta(2, 'gasto', 1000000, date '2027-07-05', 'Honorarios', caja,
    p_beneficiario => 'Juan Pérez', p_tercero_documento => '1234567', p_retencion => 'honorarios_pn', p_declarante => false);
  assert (select retencion_valor from public.movimientos where id = m) = 110000, 'no declarante 11 %';
  assert not (select declarante from public.terceros where documento = '1234567'), 'queda guardado como no declarante';
  -- La misma persona ahora dice que sí declara: 10 % y se actualiza
  m := public.registrar_movimiento_cuenta(2, 'gasto', 1000000, date '2027-07-06', 'Honorarios', caja,
    p_tercero_documento => '1234567', p_retencion => 'honorarios_pn', p_declarante => true);
  assert (select retencion_valor from public.movimientos where id = m) = 100000, 'declarante 10 %';
  assert (select declarante from public.terceros where documento = '1234567'), 'se actualiza a declarante';
end $$;
reset role;

select 'TODAS LAS PRUEBAS PASARON' as resultado;
