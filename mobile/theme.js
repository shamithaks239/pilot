export const colors = {
  bg: "#F4F6FB",
  card: "#FFFFFF",
  text: "#1B2333",
  sub: "#6B7280",
  primary: "#4F46E5",
  warnBg: "#FFF4E5",
  warnBar: "#F59E0B",
  errBg: "#FEECEC",
  errBar: "#EF4444",
};

// One style per block type from the backend (the "kind" field)
export const kindStyle = {
  class: { bg: "#E0ECFF", bar: "#3B82F6", label: "CLASS" },
  event: { bg: "#EDE4FF", bar: "#8B5CF6", label: "EVENT" },
  work: { bg: "#DDF6E6", bar: "#22C55E", label: "FOCUS WORK" },
  meal: { bg: "#ECEEF2", bar: "#9CA3AF", label: "MEAL" },
};

// One badge style per message source
export const sourceStyle = {
  gmail: { bg: "#FDE8E8", fg: "#DC2626", label: "GMAIL" },
  whatsapp: { bg: "#DCF7E3", fg: "#16A34A", label: "WHATSAPP" },
  linkedin: { bg: "#E0EEFF", fg: "#0A66C2", label: "LINKEDIN" },
  manual: { bg: "#ECEEF2", fg: "#4B5563", label: "TYPED BY YOU" },
};