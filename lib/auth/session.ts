import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server.ts';
import { HOME, type Role } from './roles.ts';

export type Me = {
  userId: string;
  email: string;
  role: Role;
  regNo: string | null;
  employeeId: string | null;
  name: string;
};

// The signed-in user with their role, or null. getUser() checks the token with Supabase.
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: p } = await supabase.from('profiles').select('role, reg_no, employee_id, active').eq('user_id', user.id).maybeSingle();
  if (!p || !p.active) return null;

  let name = 'HOD / Admin';
  if (p.role === 'student' && p.reg_no) {
    const { data } = await supabase.from('students').select('name').eq('reg_no', p.reg_no).maybeSingle();
    name = data?.name ?? p.reg_no;
  } else if (p.role === 'teacher' && p.employee_id) {
    const { data } = await supabase.from('teachers').select('name').eq('employee_id', p.employee_id).maybeSingle();
    name = data?.name ?? p.employee_id;
  }
  return { userId: user.id, email: user.email ?? '', role: p.role, regNo: p.reg_no, employeeId: p.employee_id, name };
});

export async function requireRole(role: Role): Promise<Me> {
  const me = await getMe();
  if (!me) redirect('/login');
  if (me.role !== role) redirect(HOME[me.role]);
  return me;
}
