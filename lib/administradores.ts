export type Administrador = {
  email: string;
  nombre: string;
};

export const ADMINISTRADORES: readonly Administrador[] = [
  { email: "isa@parnerd.com", nombre: "Isabel" },
  { email: "kenneth.calderon@tipscr.com", nombre: "Kenneth Calderon" },
  { email: "lbarrantes@tipscr.com", nombre: "Layin Barrantes" },
  { email: "allan@parnerd.com", nombre: "Allan" },
];

export function isAdministradorEmail(email: string | undefined): boolean {
  if (!email) return false;
  const normalized = decodeURIComponent(email).toLowerCase().trim();
  return ADMINISTRADORES.some(
    (admin) => admin.email.toLowerCase() === normalized
  );
}

export function getAdministradorByEmail(email: string): Administrador | null {
  const normalized = decodeURIComponent(email).toLowerCase().trim();
  return (
    ADMINISTRADORES.find(
      (admin) => admin.email.toLowerCase() === normalized
    ) ?? null
  );
}
