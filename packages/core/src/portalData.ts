import { createClient } from '@supabase/supabase-js';
import { parsePortalRuntime } from './portalRuntime';

export function portalData(input: unknown, currentOrigin: string) {
  const config = parsePortalRuntime(input, currentOrigin);
  const client = createClient(config.api, config.publishableKey, { auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false } });
  return {
    environment: config.environment,
    async signIn(email: string, password: string) {
      const result = await client.auth.signInWithPassword({ email, password });
      if (result.error || !result.data.user) throw new Error('Sign-in failed');
      const profile = await client.from('profiles').select('id,role,full_name').eq('id', result.data.user.id).single();
      if (profile.error || !profile.data || !['teacher','office','parent'].includes(profile.data.role)) {
        await client.auth.signOut({scope:'local'});
        throw new Error('Portal profile unavailable');
      }
      return profile.data;
    },
    async visibleLessons(role: 'teacher' | 'office' | 'parent') {
      // Role selects a view only; database roles and RLS decide what the user receives.
      const result = role === 'parent'
        ? await client.from('parent_register').select('slot_id,lesson_date,status,shared_note').order('lesson_date')
        : await client.from('lesson_slots').select('id,lesson_date,starts_at,lesson_type').order('lesson_date');
      if (result.error) throw new Error('Lessons unavailable');
      return result.data;
    },
    async registerMarks(slot: string) {
      const result = await client.from('attendance').select('slot_id,pupil_id,status,note,note_shared_with_parent').eq('slot_id', slot);
      if (result.error) throw new Error('Register unavailable');
      return result.data as {slot_id:string;pupil_id:string;status:string|null;note:string|null;note_shared_with_parent:boolean}[];
    },
    async updateMark(slot: string, pupil: string, status: 'present' | 'late' | 'absent', note: string, share: boolean) {
      const result = await client.from('attendance').update({ status, note: note || null, note_shared_with_parent: share }).eq('slot_id', slot).eq('pupil_id', pupil).select('slot_id').maybeSingle();
      if (result.error || !result.data) throw new Error('Register change not saved');
    },
    async signOut() {
      const result = await client.auth.signOut({scope:'local'});
      if (result.error) throw new Error('Sign-out failed');
    },
  };
}
