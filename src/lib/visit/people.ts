// People the visitor can be in third person. From the Microsoft Rocketbox library (MIT, Copyright (c) 2020 Microsoft).
export interface Person { id: string; label: string; moves: "m" | "f" }
/** In the order of the pictures in people.webp. */
export const PEOPLE: Person[] = [
  { id: "obra_m", label: "Obra", moves: "m" }, { id: "obra_f", label: "Obra", moves: "f" },
  { id: "terno_m", label: "Executivo", moves: "m" }, { id: "terno_f", label: "Executiva", moves: "f" },
  { id: "casual_m1", label: "Camisa", moves: "m" }, { id: "casual_f1", label: "Camiseta", moves: "f" },
  { id: "casual_m2", label: "Jaqueta", moves: "m" }, { id: "casual_f2", label: "Blazer", moves: "f" },
  { id: "casual_m3", label: "Paletó", moves: "m" }, { id: "casual_f3", label: "Cardigã", moves: "f" },
  { id: "medico_m", label: "Médico", moves: "m" }, { id: "medico_f", label: "Médica", moves: "f" },
  { id: "cirurgiao_m", label: "Cirurgião", moves: "m" }, { id: "enfermeira_f", label: "Enfermeira", moves: "f" },
];
export const personOf = (id: string | null | undefined) => PEOPLE.find((p) => p.id === id) ?? PEOPLE[0]!;
