import { Workspace } from '@/components/organisms/workspace';
import { serverClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export default async function WorkspacePage() {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/sign-in');
  return <Workspace />;
}
