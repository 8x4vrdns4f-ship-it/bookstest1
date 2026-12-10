import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { cancelPolicyText, cancelDeadlineText } from "@/lib/cancelPolicy";
import { type CancelQuote, quoteText, cancelResultText } from "@/lib/cancelQuote";
import { currencySymbol, statusLabel } from "@/lib/clientPortal";
import { downloadIcs, googleCalendarUrl } from "@/lib/ics";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Calendar, CalendarPlus, Clock, MapPin, Navigation, Phone, User, AlertCircle, CheckCircle2, XCircle } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import SEO from "@/components/SEO";

interface BookingInfo {
  id: string;
  service: string;
  booking_date: string;
  booking_time: string;
  duration_minutes: number;
  client_name: string;
  status: string;
  deposit_amount: number | null;
  payment_status: string;
  confirmation_code: string | null;
  payment_option?: string | null;
  start_utc?: string;
}

interface BusinessInfo {
  business_name?: string;
  business_address?: string;
  business_phone?: string;
  cancellation_hours?: number;
  currency?: string;
  timezone?: string;
}

const ManageBooking = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingInfo | null>(null);
  const [business, setBusiness] = useState<BusinessInfo>({});
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [quote, setQuote] = useState<CancelQuote | null>(null);
  const [quoteError, setQuoteError] = useState(false);
  const [resultNote, setResultNote] = useState<string>("");

  const loadQuote = async () => {
    if (!token) return;
    setQuote(null);
    setQuoteError(false);
    try {
      const { data } = await supabase.functions.invoke("cancel-booking-client", { body: { token, preview: true } });
      if (data?.ok) setQuote(data as CancelQuote);
      else setQuoteError(true);
    } catch {
      setQuoteError(true);
    }
  };

  useEffect(() => {
    if (!token) {
      setError("Invalid link");
      setLoading(false);
      return;
    }
    const run = async () => {
      try {
        const { data, error: fnError } = await supabase.functions.invoke("get-client-booking", {
          body: { token },
        });
        if (fnError || !data?.ok) {
          setError(data?.error || "Could not load booking");
        } else {
          setBooking(data.booking);
          setBusiness(data.business || {});
        }
      } catch (e) {
        setError("Something went wrong");
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [token]);

  const handleCancel = async () => {
    if (!token) return;
    setCancelling(true);
    try {
      const { data } = await supabase.functions.invoke("cancel-booking-client", {
        body: { token },
      });
      if (data?.ok) {
        setCancelled(true);
        setResultNote(cancelResultText(data));
        setBooking((prev) => prev ? { ...prev, status: "cancelled_by_client" } : prev);
      } else {
        setError(data?.error || "Could not cancel booking");
      }
    } catch {
      setError("Could not cancel booking");
    } finally {
      setCancelling(false);
    }
  };

  const fmtDate = (d: string) => {
    try { return new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
    catch { return d; }
  };

  const canCancel = booking && !["cancelled_by_client", "cancelled", "completed", "no_show"].includes(booking.status);
  const calendarEvent = booking ? {
    title: `${booking.service}: ${business.business_name || "Booking"}`,
    description: booking.confirmation_code ? `Confirmation code: ${booking.confirmation_code}` : undefined,
    location: business.business_address || undefined,
    date: booking.booking_date,
    time: (booking.booking_time || "").slice(0, 5),
    durationMinutes: booking.duration_minutes,
  } : null;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <SEO title="Manage your booking — BookSuite" description="View or cancel your booking" path={`/booking/manage/${token}`} noIndex />
      <div className="w-full max-w-md">
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <Alert variant="destructive" className="border-destructive/20">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : !booking ? null : (
          <Card className="surface-card">
            <CardHeader>
              {business.business_name && <p className="text-sm text-muted-foreground">{business.business_name}</p>}
              <CardTitle className="text-lg font-semibold">
                {cancelled || ["cancelled", "cancelled_by_client"].includes(booking.status) ? (
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-success" />
                    Booking cancelled
                  </span>
                ) : (
                  booking.service
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sm">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <span>{booking.client_name}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{fmtDate(booking.booking_date)}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span>{(booking.booking_time || "").slice(0, 5)} · {booking.duration_minutes} min</span>
                </div>
                {business.business_address && (
                  <div className="flex items-center gap-3 text-sm">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span>{business.business_address}</span>
                  </div>
                )}
                {business.business_phone && (
                  <div className="flex items-center gap-3 text-sm">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <a href={`tel:${business.business_phone}`} className="inline-flex min-h-10 items-center hover:text-primary">{business.business_phone}</a>
                  </div>
                )}
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-muted-foreground">Service:</span>
                  <span>{booking.service}</span>
                </div>
                {booking.confirmation_code && (
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-muted-foreground">Code:</span>
                    <span className="font-mono font-semibold">{booking.confirmation_code}</span>
                  </div>
                )}
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-muted-foreground">Status:</span>
                  <span className={
                    booking.status === "confirmed" ? "text-success font-medium" :
                    booking.status === "cancelled_by_client" ? "text-muted-foreground" :
                    "text-foreground"
                  }>
                    {statusLabel(booking.status)}
                  </span>
                </div>
                {["paid", "refunded", "partially_refunded"].includes(booking.payment_status) && booking.deposit_amount != null && Number(booking.deposit_amount) > 0 && (
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-muted-foreground">{booking.payment_status === "refunded" ? "Refunded:" : booking.payment_status === "partially_refunded" ? "Partly refunded:" : "Paid:"}</span>
                    <span>{currencySymbol(business.currency)}{Number(booking.deposit_amount).toFixed(2)}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {canCancel && calendarEvent && (
                  <>
                    <Button variant="ghost" size="sm" className="min-h-10 gap-1.5" onClick={() => downloadIcs(calendarEvent, `${booking.service}.ics`)}>
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Add to calendar
                    </Button>
                    <Button variant="ghost" size="sm" className="min-h-10 gap-1.5" asChild>
                      <a href={googleCalendarUrl(calendarEvent)} target="_blank" rel="noopener noreferrer">Google Calendar</a>
                    </Button>
                  </>
                )}
                {business.business_address && (
                  <Button variant="ghost" size="sm" className="min-h-10 gap-1.5" asChild>
                    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.business_address)}`} target="_blank" rel="noopener noreferrer">
                      <Navigation className="h-3.5 w-3.5" />
                      Directions
                    </a>
                  </Button>
                )}
              </div>

              {canCancel && (
                <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm space-y-1">
                  {booking.start_utc && (
                    <p className="font-medium text-foreground">{cancelDeadlineText(booking.start_utc, business.cancellation_hours, business.timezone)}</p>
                  )}
                  <p className="text-muted-foreground">
                    {cancelPolicyText({ hours: business.cancellation_hours, deposit: booking.deposit_amount, currency: business.currency, paidInFull: booking.payment_option === "full" })}
                  </p>
                </div>
              )}

              {cancelled && (
                <p className="text-sm text-muted-foreground">
                  {resultNote || "Your cancellation has been processed."}
                </p>
              )}

              {canCancel && (
                <AlertDialog onOpenChange={(o) => { if (o) loadQuote(); }}>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" className="w-full gap-2">
                      <XCircle className="h-4 w-4" />
                      Cancel booking
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="bg-card border-border">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
                      <AlertDialogDescription className={quote?.late && quote.kept > 0 ? "text-destructive font-medium" : "text-muted-foreground"}>
                        {quoteError ? (
                        <span className="block space-y-2">
                          <span className="block">We couldn't check your cancellation terms. Please try again, or contact {business.business_name || "the business"}.</span>
                          <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={loadQuote}>Try again</Button>
                        </span>
                      ) : quoteText(quote)}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel asChild>
                        <Button variant="outline">Keep booking</Button>
                      </AlertDialogCancel>
                      <AlertDialogAction asChild>
                        <Button
                          variant="destructive"
                          onClick={handleCancel}
                          disabled={cancelling || !quote}
                        >
                          {cancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : "Yes, cancel"}
                        </Button>
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}

              <Button variant="outline" className="w-full min-h-10 h-auto whitespace-normal" onClick={() => navigate("/my-bookings")}>
                Reschedule or see all my bookings
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default ManageBooking;
