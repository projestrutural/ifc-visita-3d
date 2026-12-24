// People the visitor can be in third person. From the Microsoft Rocketbox library (MIT, Copyright (c) 2020 Microsoft).
export interface Person { id: string; label: string; moves: "m" | "f"; /** dressed for a job: many may look alike */ job?: true }
/** In the order of the pictures in people.webp. */
export const PEOPLE: Person[] = [
  { id: "obra_m", label: "Obra", moves: "m", job: true }, { id: "obra_f", label: "Obra", moves: "f", job: true },
  { id: "terno_m", label: "Executivo", moves: "m" }, { id: "terno_f", label: "Executiva", moves: "f" },
  { id: "casual_m1", label: "Camisa", moves: "m" }, { id: "casual_f1", label: "Camiseta", moves: "f" },
  { id: "casual_m2", label: "Jaqueta", moves: "m" }, { id: "casual_f2", label: "Blazer", moves: "f" },
  { id: "casual_m3", label: "Paletó", moves: "m" }, { id: "casual_f3", label: "Cardigã", moves: "f" },
  { id: "medico_m", label: "Médico", moves: "m", job: true }, { id: "medico_f", label: "Médica", moves: "f", job: true },
  { id: "cirurgiao_m", label: "Cirurgião", moves: "m", job: true }, { id: "enfermeira_f", label: "Enfermeira", moves: "f", job: true },
];
export const personOf = (id: string | null | undefined) => PEOPLE.find((p) => p.id === id) ?? PEOPLE[0]!;
