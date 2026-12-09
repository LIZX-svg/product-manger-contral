import { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@/api/client';
import { Search } from 'lucide-react';

interface UserSelectProps {
  value?: string;
  onChange?: (userId: string, userName?: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

interface UserOption {
  id: string;
  name: string;
  email?: string;
}

const searchUsers = async (keyword: string): Promise<UserOption[]> => {
  if (!keyword.trim()) return [];
  try {
    const { data } = await axiosForBackend.get('/api/users', {
      params: { search: keyword, pageSize: 20 },
    });
    return data.items || [];
  } catch {
    return [];
  }
};

const UserSelect = ({ value, onChange, placeholder = '选择用户', disabled }: UserSelectProps) => {
  const [keyword, setKeyword] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: options = [] } = useQuery({
    queryKey: ['user-search', keyword],
    queryFn: () => searchUsers(keyword),
    enabled: open && keyword.trim().length > 0,
    staleTime: 30000,
  });

  useEffect(() => {
    if (value && !selectedUser) {
      // 尝试加载已选用户信息
      const loadSelected = async () => {
        try {
          const { data } = await axiosForBackend.get(`/api/users/${value}`);
          if (data) setSelectedUser(data);
        } catch {
          setSelectedUser({ id: value, name: value.slice(0, 8) });
        }
      };
      loadSelected();
    }
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (user: UserOption) => {
    setSelectedUser(user);
    setKeyword('');
    setOpen(false);
    onChange?.(user.id, user.name);
  };

  const handleClear = () => {
    setSelectedUser(null);
    onChange?.('', '');
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={`flex items-center gap-2 h-10 px-3 border border-border rounded-md bg-white ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-text'
        }`}
        onClick={() => !disabled && inputRef.current?.focus()}
      >
        {selectedUser ? (
          <>
            <span className="w-6 h-6 rounded-full bg-border text-foreground text-xs inline-flex items-center justify-center flex-shrink-0">
              {selectedUser.name.charAt(0).toUpperCase()}
            </span>
            <span className="text-sm text-foreground flex-1 truncate">{selectedUser.name}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="text-muted-foreground hover:text-foreground text-xs"
              aria-label="清除选择"
            >
              ×
            </button>
          </>
        ) : (
          <>
            <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              placeholder={placeholder}
              disabled={disabled}
              className="flex-1 text-sm text-foreground bg-transparent outline-none placeholder:text-muted-foreground"
            />
          </>
        )}
      </div>
      {open && options.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-border rounded-md shadow-sm max-h-60 overflow-y-auto">
          {options.map((user) => (
            <div
              key={user.id}
              onClick={() => handleSelect(user)}
              className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-background text-sm text-foreground"
            >
              <span className="w-6 h-6 rounded-full bg-border text-xs inline-flex items-center justify-center flex-shrink-0">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <span className="flex-1 truncate">{user.name}</span>
              {user.email && (
                <span className="text-xs text-muted-foreground truncate max-w-[120px]">
                  {user.email}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export { UserSelect };
export default UserSelect;
