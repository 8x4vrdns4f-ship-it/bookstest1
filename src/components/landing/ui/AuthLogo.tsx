import BrandLogo from "@/components/BrandLogo";

/** Logo shown above the centred card on sign-in style pages. */
export default function AuthLogo() {
  return (
    <div className="mb-6 [&_a]:text-[1.75rem]">
      <BrandLogo size="sm" />
    </div>
  );
}
