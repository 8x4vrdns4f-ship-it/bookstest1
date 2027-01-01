import { useQuery } from "@tanstack/react-query";
import PageHeader from "@/components/app/PageHeader";
import SectionCard from "@/components/app/SectionCard";
import PartnerPanel from "@/components/partner/PartnerPanel";
import { callPartner } from "@/lib/partnerApi";

type Partner = { code: string; user_id: string };

export default function ReferPage() {
  const me = useQuery({
    queryKey: ["partner-me"],
    retry: false,
    queryFn: async () => (await callPartner<{ partner: Partner }>("partner-apply", { action: "my_link" })).partner,
  });

  return (
    <>
      <PageHeader title="Refer & earn" description="Share BookSuite with other businesses and earn when they pay." />
      {me.isLoading && <p className="text-muted-foreground">Loading…</p>}
      {me.isError && <SectionCard><p role="alert" className="text-sm text-muted-foreground">{me.error.message}</p></SectionCard>}
      {me.data && <PartnerPanel code={me.data.code} userId={me.data.user_id} />}
    </>
  );
}
