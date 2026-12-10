import Section from "./ui/Section";
import SectionHeading from "./ui/SectionHeading";

const steps = [
  { title: "Import your clients", text: "Bring your client list from another booking tool or a spreadsheet with a CSV upload." },
  { title: "Add your services", text: "Set your prices, appointment lengths and the staff who offer each service." },
  { title: "Share your booking link", text: "Add it to your website or social profiles, or print the QR code for your premises." },
];

const rows = [
  { label: "Commission on clients", booksuite: "None", other: "Varies by platform" },
  { label: "Contract", booksuite: "No contract", other: "Varies by platform" },
  { label: "Client relationship", booksuite: "Directly with you", other: "Varies by platform" },
];

export default function Switching() {
  return (
    <Section>
      <SectionHeading eyebrow="Switching" title="Switch without starting over" description="Keep your client list and move at your own pace. There is no contract and your clients stay yours." />
      <div className="mt-12 grid gap-12 lg:grid-cols-2 lg:gap-20">
        <ol className="space-y-8">
          {steps.map((step, index) => (
            <li key={step.title} className="grid grid-cols-[2.25rem_1fr] gap-4">
              <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-primary text-sm font-bold text-brand-deep">{index + 1}</span>
              <div>
                <h3 className="font-semibold text-foreground">{step.title}</h3>
                <p className="mt-2 max-w-[50ch] text-sm leading-6 text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="lp-card self-start overflow-hidden">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="px-5 pb-2 pt-5 text-left font-semibold text-foreground">A straightforward alternative</caption>
            <thead>
              <tr className="border-y border-border bg-secondary text-xs text-muted-foreground">
                <th className="px-5 py-4 font-medium">Compare</th>
                <th className="px-3 py-4 font-semibold text-brand-deep">BookSuite</th>
                <th className="px-5 py-4 font-medium">Marketplace apps</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b border-border/60 last:border-0">
                  <th className="px-5 py-4 font-medium text-muted-foreground">{row.label}</th>
                  <td className="px-3 py-4 font-semibold text-foreground">{row.booksuite}</td>
                  <td className="px-5 py-4 text-muted-foreground">{row.other}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Section>
  );
}
