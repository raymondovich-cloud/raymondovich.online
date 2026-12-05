// version 1.0
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

export const supabaseUrl = "https://yajybgdorhxebbigwjgi.supabase.co";
export const publishableKey = "sb_publishable_2d3FG3DEk49zKUdJDm3VrA_SAwLL1pp";

export const supabase = createClient(supabaseUrl, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
