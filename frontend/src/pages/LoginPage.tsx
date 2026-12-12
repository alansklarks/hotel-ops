import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { api } from '@/lib/api';
import { resolveStartupPage } from '@/lib/routes';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const schema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  async function onSubmit(values: FormValues) {
    try {
      const res = await api.post<{ token: string; username: string; role: string; displayName: string; startupPage?: string }>('/auth/login', values);
      setSession(res);
      toast.success(`Welcome back, ${res.displayName}`);
      navigate(resolveStartupPage(res.startupPage), { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Login failed');
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-blue-700 via-blue-600 to-slate-900 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 rounded-full bg-blue-600 p-3 text-white">
            <Building2 className="h-7 w-7" />
          </div>
          <CardTitle className="text-xl">Hotel Management System</CardTitle>
          <p className="text-sm text-slate-500">Sign in to the front desk</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username">Username</Label>
              <Input id="username" autoComplete="username" {...register('username')} />
              {errors.username && <p className="text-xs text-red-600">{errors.username.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="current-password" {...register('password')} />
              {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          <div className="mt-5 rounded-md bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <p className="font-medium">First-run local accounts</p>
            <p>Administrator: <code>admin</code> / <code>admin123</code></p>
            <p>Receptionist: <code>receptionist</code> / <code>reception123</code></p>
            <p className="mt-1">Change these passwords after first login (Settings → Users).</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
