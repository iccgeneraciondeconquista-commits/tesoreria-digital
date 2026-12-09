export type Rol = 'admin' | 'pastor' | 'tesorero' | 'lider' | 'auditor';

export type Perfil = {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  activo: boolean;
  debe_cambiar_clave?: boolean;
};

export type Saldo = {
  departamento_id: number;
  nombre: string;
  activo: boolean;
  saldo_inicial: number;
  entradas: number;
  salidas: number;
  disponible: number;
  eliminado?: boolean;
};

export type Movimiento = {
  id: number;
  departamento_id: number;
  tipo: string;
  naturaleza: 'entrada' | 'salida';
  monto: number;
  fecha: string;
  descripcion: string;
  sobregiro_autorizado_por: string | null;
  reverso_de: number | null;
  anulado_por: number | null;
  motivo_anulacion: string | null;
  creado_en: string;
  departamentos?: { nombre: string } | null;
  categorias?: { nombre: string } | null;
  cuentas?: { nombre: string } | null;
  perfiles?: { nombre: string } | null;
  soportes?: { id: number; ruta: string; nombre_archivo: string }[];
};

export const NOMBRE_ROL: Record<Rol, string> = {
  admin: 'Administrador',
  pastor: 'Pastor o dirección',
  tesorero: 'Tesorero',
  lider: 'Líder de departamento',
  auditor: 'Revisor o auditor',
};

export const NOMBRE_TIPO: Record<string, string> = {
  saldo_inicial: 'Saldo inicial',
  ingreso: 'Ingreso',
  gasto: 'Gasto',
  traslado_entrada: 'Traslado recibido',
  traslado_salida: 'Traslado enviado',
  ajuste_entrada: 'Ajuste a favor',
  ajuste_salida: 'Ajuste en contra',
  reverso: 'Eliminación',
};
