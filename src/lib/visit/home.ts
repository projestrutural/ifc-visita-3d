// Is it somebody's home? Then the televisions show cartoons instead of the afternoon programme.
import type { ElementMeta } from "../ifc-categories";

const OTHER = /hospital|cl[íi]nica|\bames?\b|\bubs\b|\bupa\b|trauma|sa[úu]de|\bhotel|hostel|pousada|motel|escola|col[ée]gio|creche|universidade|faculdade|campus|\bsesc\b|\bsenac\b|\bsesi\b|shopping|\bloja|escrit[óo]rio|corporativ|comercial|industria|f[áa]brica|galp[ãa]o|quartel|pres[íi]dio|penitenci|igreja|templo|teatro|museu/i;
const HOME = /residenc|resid[êe]ncia|\bcasas?\b(?! de (m[áa]q|bomb|for[çc]a|g[áa]s|sa[úu]|cult))|sobrado|apartamento|\bapto?s?\b|\bap\.? ?\d|kitnet|moradia|habita[çc]|condom[íi]nio|\bvilla\b|\bhouse\b|\bhome\b|dwelling|apartment|\blofts?\b/i;
const SLEEP = /\bcamas?\b|ber[çc]o|guarda.?roupa|\bbeds?\b|wardrobe|criado.?mudo/i, WARD = /leito|\bmaca\b|hospital|cir[úu]rg|exame|ambulat|el[áa]stica|beliche|bunk|flower|cama de (areia|brita|concreto)/i;
const LIVING = /sof[áa]|cooktop|fog[ãa]o|geladeira|refrigerador|televis|\btv\b|mesa de (jantar|centro)|\bsofa|\bfridge|\bstove|couch/i;
const ROOM = /dorm(it[óo]rio)?\b|su[íi]te|\bquarto\b|bedroom|sala de estar|living|closet|sala [íi]ntima|varanda gourmet/i;

/** `titles` = names of the files; `care` = hospital beds and the like that were found. */
export function isHome(titles: string[], models: ElementMeta[][], care: number): boolean {
  if (care > 2) return false; const say = titles.join(" ").replace(/[_\-]+/g, " ").replace(/\.(ifc|frag|txt)\b/gi, ""); if (OTHER.test(say)) return false; if (HOME.test(say)) return true;
  let sleep = 0, living = 0, rooms = 0, all = 0, sick = 0; for (const list of models) for (const m of list) {
    const space = m.type === "IFCSPACE"; if (!space && !/FURNI|PROXY|TERMINAL|APPLIANCE|SYSTEMFURN/.test(m.type)) continue; const n = `${m.name ?? ""} ${m.family}`;
    if (space) { all++; if (ROOM.test(n)) rooms++; if (/consult[óo]rio|enferm|cirurg|sala de aula|recep[çc]|diretoria/i.test(n)) sick++; } else if (WARD.test(n)) { if (/leito|\bmaca\b|hospital|cir[úu]rg/i.test(n)) sick++; } else { if (SLEEP.test(n)) sleep++; if (LIVING.test(n)) living++; }
  }
  return !sick && ((sleep > 0 && living > 0) || (rooms > 0 && rooms * 12 >= all));
}
