export const ALL_ACCESS_FUNCOES = ["Coordenador", "Diretor"];
export const CHECKLIST_ITEMS = [
  { key: "balls", label: "Bolas (verificar pressão)" },
  { key: "match_vests", label: "Coletes" },
  { key: "armbands", label: "Braçadeiras" },
  { key: "blankets", label: "Mantas (apenas inverno)" },
  { key: "water", label: "Garrafas de água" },
  { key: "kits", label: "Equipamentos" },
  { key: "food_intra", label: "Alimentação intra-jogo" },
  { key: "food_post", label: "Alimentação pós-jogo" },
  { key: "veo", label: "VEO e suporte" },
  { key: "physio_bag", label: "Saco de fisioterapeuta" },
  { key: "ice_bag", label: "Mala de gelo" },
  { key: "referee_snacks", label: "Lanches para equipa de arbitragem (jogos em casa)" },
  { key: "rega", label: "Rega", homeOnly: true },
  { key: "match_sheets", label: "Fichas de jogo" },
  { key: "afvv_card_folder", label: "Capa de cartões AFVV" },
];

export const CHECKLIST_KEYS = CHECKLIST_ITEMS.map((i) => i.key);

export const EXPENSE_CATEGORIES = [
  "Lanches",
  "Restaurante",
  "Transporte",
  "Alojamento",
  "Material",
  "Arbitragem",
  "Outro",
];

export const FUNCOES = [
  "Team Manager",
  "Treinador Principal",
  "Coordenador",
  "Diretor",
  "Outros",
];

export const COORD = "Coordenação/Administração";
export const MATCH_ESCALOES = ["U7", "U9", "U10", "U11", "U12", "U13", "U14", "U15", "U16", "U17"];
export const ESCALOES = [COORD, ...MATCH_ESCALOES];
export const isCoordUser = (u) => u?.escalao === COORD || u?.role === "admin" || u?.role === "gestor" || ALL_ACCESS_FUNCOES.includes(u?.funcao);
export const ESCALAO_COLORS = {
  U7: "#ef4444",
  U9: "#f97316",
  U10: "#eab308",
  U11: "#22c55e",
  U12: "#14b8a6",
  U13: "#06b6d4",
  U14: "#3b82f6",
  U15: "#8b5cf6",
  U16: "#ec4899",
  U17: "#92400e",
};
export const escalaoColor = (e) => ESCALAO_COLORS[e] || "#64748b";

export const currentSeason = () => {
  const d = new Date();
  const y = d.getFullYear();
  return d.getMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
};

export const VEHICLE_TYPES = [
  { value: "carrinha_9", label: "Carrinha 9 lugares" },
  { value: "minibus", label: "Minibus" },
];
export const vehicleTypeLabel = (v) => (VEHICLE_TYPES.find((t) => t.value === v) || {}).label || "—";
export const TRIP_TYPES = [
  { value: "treino", label: "Treino" },
  { value: "prep", label: "Jogo de preparação" },
  { value: "oficial", label: "Jogo oficial" },
];
export const tripTypeLabel = (v) => (TRIP_TYPES.find((t) => t.value === v) || {}).label || "—";
export const PROVA_TYPES = ["Campeonato", "Taça"];
