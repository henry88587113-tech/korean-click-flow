import { useEffect } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

const DefaultFallback = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
  </div>
);

export default function AdminRoute({ children, fallback = <DefaultFallback /> }) {
  const { isAuthenticated, isLoadingAuth, authChecked, user, authError, checkUserAuth } = useAuth();

  useEffect(() => {
    if (!authChecked && !isLoadingAuth) {
      checkUserAuth();
    }
  }, [authChecked, isLoadingAuth, checkUserAuth]);

  // 인증 상태를 불러오는 동안 로딩 표시 (관리자 내용 미렌더링)
  if (isLoadingAuth || !authChecked) {
    return fallback;
  }

  // 로그인하지 않은 사용자는 /login으로 이동
  if (authError || !isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // 로그인했지만 admin이 아니면 안내만 표시 (관리자 화면 노출 금지)
  if (user?.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-slate-800">관리자 전용 페이지</h1>
          <p className="mt-2 text-sm text-slate-600">
            이 페이지는 관리자 권한이 필요합니다.
            <br />
            현재 계정으로는 접근할 수 없습니다.
          </p>
          <Link to="/" className="mt-6 inline-block">
            <Button className="rounded-xl bg-blue-600 hover:bg-blue-700">홈으로 돌아가기</Button>
          </Link>
        </div>
      </div>
    );
  }

  return children;
}