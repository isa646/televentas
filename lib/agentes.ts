export type Agente = {
  id: string;
  nombre: string;
};

export const AGENTES = [
  { id: "agente1", nombre: "Aura Hernandez", email: "aura.hernandez@tipscr.com" },
  { id: "agente2", nombre: "Elida Leiva", email: "elida.leiva@tipscr.com" },
  { id: "agente3", nombre: "Belky Ruiz", email: "belkys.ruiz@tipscr.com" },
  { id: "agente4", nombre: "Melissa Quiros", email: "melissa.quiros@tipscr.com" },
  { id: "agente5", nombre: "Evelyn Reyes", email: "evelyn.reyes@tipscr.com" },
  { id: "agente6", nombre: "Laureen Tellez", email: "laureen.tellez@tipscr.com" },
  { id: "agente7", nombre: "Kattya Lobo", email: "kattya.lobo@tipscr.com" },
  { id: "agente8", nombre: "Ana Quiros", email: "aquiros@tipscr.com" },
];

export function isAgenteId(id: string): id is (typeof AGENTES)[number]["id"] {
  return AGENTES.some((agente) => agente.id === id);
}

export function getAgenteById(id: string) {
  return AGENTES.find((agente) => agente.id === id);
}

export function getAgenteByEmail(email: string) {
  return AGENTES.find(
    (agente) => agente.email.toLowerCase() === email.toLowerCase()
  );
}