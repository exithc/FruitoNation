import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://amznijysagjhobnniwsv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_BCYRk2S7h00ulz4ssk6MUA_6A-jllr1';

// Ce fichier crée UNE seule connexion, que les autres fichiers réutilisent
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);