import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Home } from 'lucide-react';

const NotFound = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-[56px] font-bold tracking-[-0.02em] text-foreground mb-4">
          404
        </h1>
        <p className="text-lg text-muted-foreground mb-6">
          抱歉，您访问的页面不存在
        </p>
        <Link to="/">
          <Button>
            <Home className="size-4" />
            返回首页
          </Button>
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
