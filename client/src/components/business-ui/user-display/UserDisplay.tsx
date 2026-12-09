import { useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@/api/client';

interface UserDisplayProps {
  userId: string;
  size?: 'sm' | 'md' | 'lg';
  showAvatar?: boolean;
}

interface UserInfo {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
}

const fetchUser = async (userId: string): Promise<UserInfo | null> => {
  try {
    const { data } = await axiosForBackend.get(`/api/users/${userId}`);
    return data;
  } catch {
    return null;
  }
};

const UserDisplay = ({ userId, size = 'md', showAvatar = true }: UserDisplayProps) => {
  const { data: user } = useQuery({
    queryKey: ['user', userId],
    queryFn: () => fetchUser(userId),
    staleTime: Infinity,
    enabled: !!userId,
  });

  const displayName = user?.name || userId.slice(0, 8);
  const avatarUrl = user?.avatar;

  const sizeClasses = {
    sm: 'w-5 h-5 text-[10px]',
    md: 'w-7 h-7 text-xs',
    lg: 'w-9 h-9 text-sm',
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      {showAvatar && (
        <span
          className={`inline-flex items-center justify-center rounded-full bg-border text-foreground font-medium flex-shrink-0 ${sizeClasses[size]}`}
          aria-hidden="true"
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="w-full h-full rounded-full object-cover" />
          ) : (
            displayName.charAt(0).toUpperCase()
          )}
        </span>
      )}
      <span className="text-sm text-foreground truncate max-w-[120px]">{displayName}</span>
    </span>
  );
};

export { UserDisplay };
export default UserDisplay;
