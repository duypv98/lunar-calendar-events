import { signIn } from "next-auth/react";
import { useState } from "react";
import { toast } from "react-toastify";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const LoginForm = () => {
  const [loading, setLoading] = useState(false);

  const handleSignIn = async (formData: { account: string; password: string; }) => {
    if (loading) return;
    const { account, password } = formData;
    let msg = "Welcome back!";
    let isErr = false;
    setLoading(true);
    try {
      const res = await signIn("credentials", {
        account,
        password,
        redirect: false
      });
      if (!res.ok) {
        isErr = true;
        msg = "Something went wrong";
        const err = res.error;
        if (err === "BAD_REQUEST") msg = "Invalid account or password";
        else if (err === "WRONG_CREDENTIALS") msg = "Invalid account or password";
      }
    } catch (error) {
      isErr = true;
      msg = "Something went wrong";
    }
    if (isErr) { toast.error(msg); }
    else { toast.success(msg); }
    setLoading(false);
  }

  return <div className="flex min-h-svh items-center justify-center bg-muted p-6">
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-2xl">Sign in to your account</CardTitle>
        <CardDescription>Enter your account and password</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-6" onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.target as HTMLFormElement);
          const args = Object.fromEntries(formData);
          handleSignIn(args as any);
        }}>
          <div className="grid gap-2">
            <Label htmlFor="account">Account</Label>
            <Input id="account" name="account" placeholder="Your account" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" placeholder="••••••••" />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="animate-spin" />} Sign in
          </Button>
        </form>
      </CardContent>
    </Card>
  </div>
}

export default LoginForm;
