import ProfileDialog from "@/components/ProfileDialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut, useSession } from "next-auth/react";
import Link from 'next/link';
import { useState } from "react";

const getInitials = (name?: string | null) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .filter((_, i, parts) => i === 0 || i === parts.length - 1)
    .join("")
    .toUpperCase();

const Header = () => {
  const { data: session } = useSession();
  const name = session?.user?.name;
  const [profileOpen, setProfileOpen] = useState(false);
  return (
    <nav className="bg-[#161925] border-b border-white/10">
      <div className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Link href="/" className="text-base font-bold text-white">
          {name}
        </Link>

        <div className="flex items-center gap-3">
          <span className="text-sm text-white">{name}</span>
          <DropdownMenu>
            <DropdownMenuTrigger className="rounded-full focus:outline-hidden focus-visible:ring-2 focus-visible:ring-white/50">
              <Avatar>
                <AvatarFallback className="bg-white text-xs font-semibold text-[#1b1e2b]">
                  {getInitials(name)}
                </AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-44">
              <DropdownMenuItem onClick={() => setProfileOpen(true)}>
                Thông tin cá nhân
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/" })}>
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </nav>
  );
};

export default Header;
