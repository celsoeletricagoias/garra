import { createClient } from '@supabase/supabase-js';
import type { Entrada } from './spda/calc';

// Public by design: both values ship to every browser. Row Level Security protects the data.
const SUPABASE_URL = 'https://wvfjrffuggmeakkwdtsj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_4PJpvMVbPn5HtadTS5wxOg_6byXrLrX';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export type Status = 'rascunho' | 'aprovado';

export interface Obra {
  id: string;
  cliente: string;
  endereco: string;
  dados: Entrada;
  status: Status;
  revisao: number;
  origem_id: string | null;
  criado_em: string;
  aprovado_em: string | null;
}

export const COLUNAS = 'id, cliente, endereco, dados, status, revisao, origem_id, criado_em, aprovado_em';

export const dataBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
