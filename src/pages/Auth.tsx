import { publicOrigin } from "@/lib/publicUrl";
import { useEffect, useState } from "react";
import { lovable } from "@/integrations/lovable/index";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AuthLogo from "@/components/landing/ui/AuthLogo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { getDashboardRoute } from "@/lib/routeAfterAuth";
import { usePartnerLive, useReferral } from "@/hooks/usePartner";
import { currentReferral, referralQuery, rememberReferral } from "@/lib/referral";
import { normaliseCode } from "../../supabase/functions/_shared/partner-rules";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, signupSchema, type LoginForm, type SignupForm } from "@/lib/formSchemas";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

const Auth = () => {
  const [searchParams] = useSearchParams();
  const [isLogin, setIsLogin] = useState(searchParams.get("mode") !== "signup");
  const [showPassword, setShowPassword] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Same-origin relative path to return to after auth (used by the OAuth consent flow).
  const rawNext = searchParams.get("next") ?? "";
  const nextPath = /^\/(?!\/)/.test(rawNext) ? rawNext : "";


  // After returning from Google, send signed-in users on to where they belong.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event !== "SIGNED_IN" || !session) return;
      if (!sessionStorage.getItem("booksuite.googleAuth")) return;
      sessionStorage.removeItem("booksuite.googleAuth");
      const stored = sessionStorage.getItem("booksuite.authNext") ?? "";
      sessionStorage.removeItem("booksuite.authNext");
      const dest = /^\/(?!\/)/.test(stored) ? stored : await getDashboardRoute();
      navigate(dest);
    });
    (async () => {
      if (!sessionStorage.getItem("booksuite.googleAuth")) return;
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      sessionStorage.removeItem("booksuite.googleAuth");
      const stored = sessionStorage.getItem("booksuite.authNext") ?? "";
      sessionStorage.removeItem("booksuite.authNext");
      navigate(/^\/(?!\/)/.test(stored) ? stored : await getDashboardRoute());
    })();
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  const handleGoogle = async () => {
    setLoading(true);
    sessionStorage.setItem("booksuite.googleAuth", "1");
    if (nextPath) sessionStorage.setItem("booksuite.authNext", nextPath);
    const typed = typedReferral();
    if (typed) rememberReferral(typed);
    // The code rides in the return address, so nothing is stored for it.
    const query = partnerLive ? referralQuery() : "";
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/auth${query ? `?${query}` : ""}`,
      extraParams: { prompt: "select_account" },
    });
    if (result.error) {
      sessionStorage.removeItem("booksuite.googleAuth");
      toast({ title: "Google sign-in failed", description: result.error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    if (result.redirected) return;
    sessionStorage.removeItem("booksuite.googleAuth");
    sessionStorage.removeItem("booksuite.authNext");
    toast({ title: "Welcome!" });
    navigate(nextPath || (await getDashboardRoute()));
  };

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const signupForm = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { displayName: "", email: "", password: "", referralCode: "" },
  });

  const { data: partnerLive } = usePartnerLive();
  const referral = useReferral().current;
  useEffect(() => {
    if (partnerLive && referral && !isLogin && !signupForm.getValues("referralCode")) {
      signupForm.setValue("referralCode", referral.code);
    }
  }, [partnerLive, referral?.code, isLogin, signupForm]);

  /** The code in the sign-up box; an untouched link code keeps its click time. */
  const typedReferral = () => {
    if (!partnerLive || isLogin) return null;
    const code = normaliseCode(signupForm.getValues("referralCode"));
    if (!code) return null;
    const known = currentReferral();
    return known?.code === code ? known : { code, at: Date.now(), source: "code" as const };
  };

  

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      toast({ title: "Email required", variant: "destructive" });
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
      redirectTo: `${publicOrigin()}/reset-password`,
    });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Check your email", description: "We've sent you a password reset link." });
      setIsForgot(false);
    }
    setLoading(false);
  };

  const onSubmit = async (values: LoginForm | SignupForm) => {
    setLoading(true);
    if (isLogin) {
      const v = values as LoginForm;
      const { data, error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password });
      if (error) {
        if (error.message.toLowerCase().includes("email not confirmed")) {
          localStorage.setItem("booksuite.pendingVerificationEmail", v.email);
          toast({ title: "Verify your email", description: "Please confirm your email to continue." });
          navigate("/verify-email", { state: { email: v.email } });
        } else {
          toast({ title: "Login failed", description: error.message, variant: "destructive" });
        }
      } else if (data.user && !data.user.email_confirmed_at) {
        localStorage.setItem("booksuite.pendingVerificationEmail", v.email);
        toast({ title: "Verify your email", description: "Please confirm your email to continue." });
        navigate("/verify-email", { state: { email: v.email } });
      } else {
        toast({ title: "Welcome back!" });
        if (nextPath) {
          window.location.href = nextPath;
        } else {
          const route = await getDashboardRoute();
          navigate(route);
        }
      }
    } else {
      const v = values as SignupForm;
      const typed = typedReferral();
      const { error } = await supabase.auth.signUp({
        email: v.email,
        password: v.password,
        options: {
          data: {
            display_name: v.displayName,
            // Saved on the account so verifying on another device still counts.
            ...(typed ? { referral_code: typed.code, referral_at: typed.at, referral_source: typed.source } : {}),
          },
          emailRedirectTo: `${publicOrigin()}/verify-email${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""}`,
        },
      });
      if (error) {
        toast({ title: "Signup failed", description: error.message, variant: "destructive" });
      } else {
        localStorage.setItem("booksuite.pendingVerificationEmail", v.email);
        toast({ title: "Account created!", description: "Check your email to verify." });
        navigate("/verify-email", { state: { email: v.email } });
      }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEO
        title={isLogin ? "Log In — BookSuite" : "Sign Up — BookSuite"}
        description={isLogin ? "Log in to BookSuite to manage your bookings, clients, and staff." : "Create a BookSuite account and start taking online bookings for your service business."}
        path="/auth"
        noIndex
      />
      <Navbar />
      <main className="auth-page flex flex-1 flex-col items-center justify-center bg-secondary px-4 py-12 md:py-20">
          <AuthLogo />
        <Card className="auth-card lp-card w-full max-w-md">
          <CardHeader className="text-center">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              {isForgot ? "Reset your password" : isLogin ? "Sign in to BookSuite" : "Create your BookSuite account"}
            </h1>


            <CardDescription className="text-muted-foreground">
              {isForgot ? "Enter your email to receive a reset link" : isLogin ? "Log in to access your dashboard" : "Create your account, then start your 30-day free trial."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isForgot ? (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="forgot-email" className="text-sm font-medium text-foreground">Email</label>
                  <Input
                    id="forgot-email"
                    type="email"
                    placeholder="you@example.com"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    required
                    className="bg-secondary border-border text-foreground placeholder:text-muted-foreground"
                  />
                </div>
                <Button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold">
                  {loading ? "Sending..." : "Send Reset Link"}
                </Button>
                <p className="text-center text-sm text-muted-foreground mt-4">
                  <button
                    type="button"
                    onClick={() => setIsForgot(false)}
                    className="text-primary hover:text-primary/80 font-semibold transition-colors"
                  >
                    Back to Login
                  </button>
                </p>
              </form>
            ) : isLogin ? (
              <Form {...loginForm} key="login-form">
                <form onSubmit={loginForm.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={loginForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input
                            type="email"
                            autoComplete="email"
                            placeholder="you@example.com"
                            {...field}
                            className="bg-secondary border-border text-foreground placeholder:text-muted-foreground"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={loginForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Password</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Input
                              type={showPassword ? "text" : "password"}
                              autoComplete="current-password"
                              placeholder="••••••••"
                              {...field}
                              className="bg-secondary border-border text-foreground placeholder:text-muted-foreground pr-10"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                              aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setIsForgot(true)}
                    className="text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    Forgot password?
                  </button>
                  <Button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold">
                    {loading ? "Please wait..." : "Log In"}
                  </Button>
                </form>
              </Form>
            ) : (
              <Form {...signupForm} key="signup-form">
                <form onSubmit={signupForm.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={signupForm.control}
                    name="displayName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Your name</FormLabel>
                        <FormControl>
                          <Input
                            autoComplete="name"
                            placeholder="Your name"
                            {...field}
                            className="bg-secondary border-border text-foreground placeholder:text-muted-foreground"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={signupForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input
                            type="email"
                            autoComplete="email"
                            placeholder="you@example.com"
                            {...field}
                            className="bg-secondary border-border text-foreground placeholder:text-muted-foreground"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={signupForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Password</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Input
                              type={showPassword ? "text" : "password"}
                              autoComplete="new-password"
                              placeholder="••••••••"
                              {...field}
                              className="bg-secondary border-border text-foreground placeholder:text-muted-foreground pr-10"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                              aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {partnerLive && (
                    <FormField
                      control={signupForm.control}
                      name="referralCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Referral code (optional)</FormLabel>
                          <FormControl>
                            <Input
                              autoComplete="off"
                              maxLength={12}
                              {...field}
                              className="bg-secondary border-border text-foreground uppercase placeholder:text-muted-foreground"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                  <Button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold">
                    {loading ? "Please wait..." : "Sign Up"}
                  </Button>
                </form>
              </Form>
            )}
            {!isForgot && (
              <>
                <div className="flex items-center gap-3 my-5">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground">or</span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <Button type="button" variant="outline" disabled={loading} onClick={handleGoogle} className="w-full gap-2 font-semibold">
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                  Continue with Google
                </Button>
              </>
            )}
            {!isForgot && (
              <p className="text-center text-sm text-muted-foreground mt-6">
                {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
                <button
                  onClick={() => {
                    setIsLogin(!isLogin);
                    loginForm.reset();
                    signupForm.reset();
                  }}
                  className="text-primary hover:text-primary/80 font-semibold transition-colors"
                >
                  {isLogin ? "Sign Up" : "Log In"}
                </button>
              </p>
            )}
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
  );
};

export default Auth;
