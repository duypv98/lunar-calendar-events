import { apiGetProfile, apiSendDiscordTest, apiUpdateProfile } from "@/apis/user.api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, SendIcon } from "lucide-react";
import { useSession } from "next-auth/react";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const ProfileDialog = ({ open, onOpenChange }: Props) => {
  const { update } = useSession();
  const [account, setAccount] = useState("");
  const [name, setName] = useState("");
  const [discordId, setDiscordId] = useState("");
  const [savedDiscordId, setSavedDiscordId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = loading || saving;
  const canSendTest = !!savedDiscordId && discordId.trim() === savedDiscordId;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    apiGetProfile()
      .then((profile) => {
        if (cancelled) return;
        setAccount(profile.account);
        setName(profile.name ?? "");
        setDiscordId(profile.discord_id ?? "");
        setSavedDiscordId(profile.discord_id ?? "");
      })
      .catch((err: any) => !cancelled && toast.error(err.response?.data?.error ?? "Có lỗi xảy ra"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      const profile = await apiUpdateProfile({ name: name.trim(), discord_id: discordId.trim() || null });
      setSavedDiscordId(profile.discord_id ?? "");
      await update({ name: profile.name });
      toast.success("Đã cập nhật thông tin");
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error ?? "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setSending(true);
    try {
      await apiSendDiscordTest();
      toast.success("Đã gửi tin nhắn thử");
    } catch (err: any) {
      toast.error(err.response?.data?.error ?? "Có lỗi xảy ra");
    } finally {
      setSending(false);
    }
  };

  return <Dialog open={open} onOpenChange={(value) => !saving && onOpenChange(value)}>
    <DialogContent className="sm:max-w-md">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>Thông tin cá nhân</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-account">Tài khoản</Label>
          <Input id="profile-account" value={account} readOnly disabled />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-name">Tên</Label>
          <Input
            id="profile-name"
            required
            maxLength={100}
            disabled={loading}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-discord-id">Discord ID</Label>
          <Input
            id="profile-discord-id"
            inputMode="numeric"
            pattern="\d{17,20}"
            placeholder="123456789012345678"
            disabled={loading}
            value={discordId}
            onChange={(e) => setDiscordId(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Bật Developer Mode trong Discord, chuột phải vào tên → Copy User ID.
          </p>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || sending || !canSendTest}
              onClick={handleSendTest}
            >
              {sending ? <Loader2 className="animate-spin" /> : <SendIcon />}
              Gửi tin nhắn thử
            </Button>
            {!loading && !canSendTest && <span className="text-xs text-muted-foreground">
              Lưu Discord ID trước khi gửi thử
            </span>}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Hủy</Button>
          <Button type="submit" disabled={busy} className="bg-[#3f63ad] text-white hover:bg-[#3f63ad]/90">
            {busy && <Loader2 className="animate-spin" />}
            Lưu
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export default ProfileDialog;
