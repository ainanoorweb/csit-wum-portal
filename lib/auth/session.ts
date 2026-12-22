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
  // role and name in one request (the name comes through the student or teacher link)
  const { data: p } = await supabase.from('profiles')
    .select('role, reg_no, employee_id, active, student:students(name), teacher:teachers(name)')
    .eq('user_id', user.id).maybeSingle<{ role: Role; reg_no: string | null; employee_id: string | null; active: boolean; student: { name: string } | null; teacher: { name: string } | null }>();
  if (!p || !p.active) return null;

  let name = 'HOD / Admin';
  if (p.role === 'student' && p.reg_no) name = p.student?.name ?? p.reg_no;
  else if (p.role === 'teacher' && p.employee_id) name = p.teacher?.name ?? p.employee_id;
  return { userId: user.id, email: user.email ?? '', role: p.role, regNo: p.reg_no, employeeId: p.employee_id, name };
});

export async function requireRole(role: Role): Promise<Me> {
  const me = await getMe();
  if (!me) redirect('/login');
  if (me.role !== role) redirect(HOME[me.role]);
  return me;
}
