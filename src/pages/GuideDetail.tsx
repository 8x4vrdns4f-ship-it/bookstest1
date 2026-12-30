import { Link, useParams } from "react-router-dom";
import JsonLd from "@/components/JsonLd";
import { ArrowLeft } from "lucide-react";
import Container from "@/components/landing/ui/Container";
import CtaCard from "@/components/landing/ui/CtaCard";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";

type Guide = {
  slug: string;
  title: string;
  description: string;
  datePublished: string;
  readTime: string;
  body: JSX.Element;
};

const GUIDES: Guide[] = [
  {
    slug: "online-booking-system-for-small-business",
    title: "How to choose an online booking system for your small business",
    description:
      "A practical guide to picking an online booking system for a small service business: what to look for, what to avoid, and the features that actually matter day-to-day.",
    datePublished: "2026-07-07",
    readTime: "6 min read",
    body: (
      <>
        <p>
          If you run a small service business (a salon, a gym, a mobile trade, a tutoring
          practice), the booking system you pick has an outsized effect on how much time you
          spend on admin versus doing the work. This guide walks through what actually
          matters when you're comparing an online booking system for small business use, and
          the traps to avoid.
        </p>

        <h2>What "good" looks like</h2>
        <p>
          A good booking system does four jobs well: it takes bookings 24/7 without you
          being involved, it collects a deposit so people don't ghost, it reminds customers
          before their appointment, and it gives you a single view of your day. Anything
          beyond that (staff scheduling, gift cards, reviews, analytics) is a bonus, but
          if the core four aren't rock-solid, none of the extras matter.
        </p>

        <h2>Features that pay for themselves</h2>
        <ul>
          <li>
            <strong>Deposits.</strong> The single biggest lever against no-shows.
          </li>
          <li>
            <strong>Embeddable booking widget.</strong> If you already have a website, you
            want a snippet of HTML you can paste in, not a redirect to some other domain
            where you lose the customer.
          </li>
          <li>
            <strong>Automated reminders.</strong> A reminder the day before catches most
            people who would otherwise forget.
          </li>
          <li>
            <strong>Staff scheduling.</strong> The moment you have two people taking
            bookings, you need shifts, availability, and per-staff calendars.
          </li>
        </ul>

        <h2>Traps to avoid</h2>
        <p>
          Watch out for booking platforms that own the relationship with your customer:
          the ones that list you in their own marketplace and email your clients under their
          brand. That's fine if you want the marketing lift, but you don't own the
          audience. For a business with its own website and existing customers, you almost
          always want software that sits quietly behind your brand.
        </p>

        <h2>How BookSuite fits</h2>
        <p>
          BookSuite is built specifically for small service businesses: deposits via Stripe,
          an embeddable widget, staff management, automated reminders, and no marketplace
          layer between you and your customers.{" "}
          <Link to="/pricing" className="text-primary underline">
            See pricing
          </Link>{" "}
          or{" "}
          <Link to="/auth?mode=signup" className="text-primary underline">
            start a 30-day free trial
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    slug: "how-to-take-deposits-for-appointments",
    title: "How to take deposits for appointments without losing customers",
    description:
      "Deposits dramatically cut no-shows, but done wrong they scare people off. Here's how to introduce them: the amount, the wording, and the refund policy that keeps first-timers booking.",
    datePublished: "2026-07-07",
    readTime: "5 min read",
    body: (
      <>
        <p>
          Every service business that has ever taken bookings has been burnt by a no-show.
          The customer forgets, gets busy, or just changes their mind, and you've lost a
          slot you could have sold twice over. Deposits fix this. The trick is introducing
          them without scaring off first-time customers.
        </p>

        <h2>How much to charge</h2>
        <p>
          A deposit between <strong>15% and 25%</strong> of the booking price is the sweet
          spot. Small enough that a genuine customer won't hesitate, big enough that a
          time-waster will hesitate. For a £50 appointment, £10 is ideal. For a £200
          appointment, £30 to £40.
        </p>

        <h2>What to call it</h2>
        <p>
          Don't call it a "deposit" if you can avoid it. The word triggers hesitation.
          Instead, use "booking fee" or "reservation payment", and make clear it comes off
          the final price. On the booking page: "A £10 booking fee secures your slot and
          comes off your final bill."
        </p>

        <h2>Your refund policy</h2>
        <p>
          Be explicit and generous inside your cancellation window, strict outside it. A
          typical policy: <em>fully refundable if cancelled 24 hours before your
          appointment; non-refundable inside 24 hours</em>. Publish it on the booking page
          so nobody feels tricked. For wording you can copy, see our guide to{" "}
          <Link to="/guides/cancellation-policy-for-appointments" className="text-primary underline">
            writing a cancellation policy
          </Link>
          .
        </p>

        <h2>Rolling it out to existing customers</h2>
        <p>
          If you have regulars, send a one-off email explaining the change is because
          no-shows have made it hard to keep everyone else's appointments on time. Almost
          nobody objects when it's framed as fairness to other customers.
        </p>

        <h2>Automating it in BookSuite</h2>
        <p>
          BookSuite saves the customer's card via Stripe when they book, takes the deposit
          when you confirm, and refunds it automatically when a customer cancels outside
          your policy window. Inside it, the deposit is kept.{" "}
          <Link to="/auth?mode=signup" className="text-primary underline">
            Start a free trial
          </Link>{" "}
          and turn deposits on from Settings.
        </p>
      </>
    ),
  },
  {
    slug: "reduce-no-shows-appointment-reminders",
    title: "The no-show playbook: appointment reminders that actually work",
    description:
      "Automated reminders reduce no-shows dramatically, but the timing and channel matter more than most people realise. Here's the reminder sequence to use.",
    datePublished: "2026-07-07",
    readTime: "4 min read",
    body: (
      <>
        <p>
          Reminders are the second-biggest lever against no-shows, right after deposits. But
          most businesses either send too few (one email the morning of, which people miss)
          or too many (three emails and a text, so customers unsubscribe and you lose the
          channel entirely).
        </p>

        <h2>The reminder sequence that works</h2>
        <ol>
          <li>
            <strong>Confirmation, as soon as the booking is accepted.</strong> The date,
            time, service and address in one place.
          </li>
          <li>
            <strong>24-hour reminder.</strong> Sent the day before. This is the reminder
            that saves the most appointments. It catches people while they can still
            reschedule if something's come up.
          </li>
        </ol>

        <h2>Channel: email vs SMS</h2>
        <p>
          SMS has higher open rates but is more expensive and easier to opt out of. Email is
          free, universal and, with a good subject line ("Your appointment tomorrow at 2
          PM"), nearly as effective. Start with email reminders. That's what BookSuite
          sends.
        </p>

        <h2>What to put in the reminder</h2>
        <p>
          Keep it short: date, time, service, address, and a single button to reschedule or
          cancel. Don't upsell in a reminder. That's what marketing emails are for.
          Reminders should feel like a favour, not a sales pitch.
        </p>

        <h2>Reminders in BookSuite</h2>
        <p>
          BookSuite automatically sends a confirmation email when you accept a booking and a
          reminder email the day before, from a verified, authenticated sending domain, so
          they reach inboxes rather than spam folders.
          Your business name shows as the sender, and replies can land straight in your own inbox.{" "}
          Reminders are included on every plan.{" "}
          <Link to="/pricing" className="text-primary underline">
            See pricing
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    slug: "how-to-stop-no-shows-at-a-barber-shop",
    title: "How to stop no-shows at a barber shop (and take deposits that work)",
    description:
      "Saturday no-shows cost barbers real money. How to cut them with a sensible deposit, timely reminders and a booking page that does the chasing for you.",
    datePublished: "2026-10-28",
    readTime: "5 min read",
    body: (
      <>
        <p>
          A barber's day runs on tight slots. A 45-minute skin fade that doesn't turn up
          isn't just a gap. It's a chair that sat empty while someone else could have been
          in it. On a Saturday, that's the most expensive gap you'll have all week. No-shows
          are something a better booking process can reduce, and a few simple changes do
          most of the work.
        </p>

        <h2>Why barbers feel no-shows more than most</h2>
        <p>
          Barbers sell short appointments back to back, so one missed slot is hard to make
          up. Many shops still take bookings through Instagram messages, which means
          there's no commitment from the client and no clear record of what was agreed. And
          the busiest days are exactly when an empty chair costs you the most.
        </p>

        <h2>1. Get bookings out of your DMs</h2>
        <p>
          Replying to messages between cuts slows everything down, and a message thread
          isn't a commitment. Give clients one booking link instead. Put it in your
          Instagram bio and print a QR code poster for the shop window, so a client can
          choose their barber, pick a time and book without waiting for you to reply.
        </p>

        <h2>2. Take a deposit</h2>
        <p>
          A deposit is the clearest way to turn "I'll probably come" into "I'm coming". Aim
          for roughly 15% to 25% of the service price: small enough that a genuine client
          won't think twice, big enough that a time-waster will. On a £45 cut and beard
          trim, a £10 deposit sits right in that range, and £10 is the smallest deposit
          BookSuite takes.
        </p>
        <p>
          Be clear about how it works. Tell clients that the deposit secures their slot and
          comes off their final price, and say so on your booking page. For more on amounts
          and wording, see our guide to{" "}
          <Link to="/guides/how-to-take-deposits-for-appointments" className="text-primary underline">
            taking deposits for appointments
          </Link>
          .
        </p>
        <p>
          With BookSuite, clients save their card online when they book, through Stripe,
          and the deposit (or the full price, if you prefer) is taken when you confirm.
          Payouts go to your own Stripe account.
        </p>

        <h2>3. Remind clients before the cut</h2>
        <p>
          Many no-shows aren't people who decided not to come. They just forgot. A
          confirmation as soon as you accept the booking and a reminder email the day before
          catch a lot of those, and BookSuite sends both automatically. There's more on timing
          in our guide to{" "}
          <Link to="/guides/reduce-no-shows-appointment-reminders" className="text-primary underline">
            appointment reminders that actually work
          </Link>
          .
        </p>

        <h2>4. Make it easy to move a booking, and keep a waitlist</h2>
        <p>
          Clients who can reschedule in a few taps will often move a booking rather than
          skip it. BookSuite sends clients a secure link by email so they can cancel,
          reschedule or rebook themselves, without messaging you in the middle of a fade.
        </p>
        <p>
          If you're fully booked, a waitlist means clients who can't get a slot join the
          queue instead of going to another shop, and you have people to offer a freed-up
          slot to.
        </p>

        <h2>5. Know what no-shows cost you</h2>
        <p>
          Work out what your missed appointments cost over a month. Our{" "}
          <Link to="/tools/no-show-calculator" className="text-primary underline">
            no-show calculator
          </Link>{" "}
          does the sums for you.
        </p>

        <h2>Putting it together in BookSuite</h2>
        <p>
          BookSuite is built for exactly this: an online booking page with a link for your
          bio and a QR code poster, deposits or full payment charged when you confirm, automatic
          reminders, a waitlist, and a separate schedule for each barber. See{" "}
          <Link to="/for/barbers" className="text-primary underline">
            BookSuite for barbers
          </Link>{" "}
          for the full picture, or{" "}
          <Link to="/pricing" className="text-primary underline">
            see pricing
          </Link>
          .
        </p>
        <p>
          Every plan starts with a 30-day free trial. A card is required, you can cancel
          before it ends, and there are no setup fees.
        </p>
      </>
    ),
  },
  {
    slug: "take-bookings-from-instagram",
    title: "How to take bookings from Instagram (link in bio + QR code)",
    description:
      "Still taking bookings by DM? How UK salons, barbers, beauty and fitness businesses can use one booking link in their bio, stories and WhatsApp, plus a QR code on the counter.",
    datePublished: "2026-11-04",
    readTime: "5 min read",
    body: (
      <>
        <p>
          If most of your bookings arrive as Instagram DMs, you already know the routine:
          "Have you got anything Saturday?", a back-and-forth about times, and a reply typed
          between clients. It works, but it ties you to your phone and a message isn't a
          commitment. The fix is simple: give people one link where they can book
          themselves.
        </p>

        <h2>1. Get your booking link</h2>
        <p>
          Every BookSuite business gets its own booking page link. In your dashboard, open
          the Share kit. From there you can:
        </p>
        <ul>
          <li><strong>Copy link:</strong> to paste anywhere you like.</li>
          <li><strong>Share to socials:</strong> opens your phone's share options so you can send it to Instagram, WhatsApp and more (or copies the link).</li>
          <li><strong>Download QR:</strong> a QR code that opens your booking page.</li>
          <li>
            <strong>Print counter poster:</strong> a ready-made poster that says "Book
            with" your business name and "Scan to book your appointment online".
          </li>
        </ul>

        <h2>2. Put the link where your clients already look</h2>
        <ul>
          <li><strong>Instagram or TikTok bio:</strong> the first place people check.</li>
          <li><strong>Story link stickers:</strong> add it whenever you post a free slot or new work.</li>
          <li><strong>WhatsApp status:</strong> handy for regulars who message you there.</li>
          <li><strong>The QR poster:</strong> on the counter, by the mirror or wherever people wait.</li>
        </ul>
        <p>
          A couple of habits help it stick. Pin a post that says "Book via the link in bio",
          and when someone DMs asking for a slot, reply with the link instead of a list of
          times. Clients waiting in the chair can scan the QR and book their next visit
          before they leave.
        </p>

        <h2>3. What your clients see</h2>
        <p>
          Booking takes seconds, with no app to download and no account to create. Clients
          pick a time, add their details and save a card. Their card is only charged if you
          accept the request. If you take a deposit, that's charged when you accept. For
          help choosing an amount and the wording, see our guide to{" "}
          <Link to="/guides/how-to-take-deposits-for-appointments" className="text-primary underline">
            taking deposits for appointments
          </Link>
          .
        </p>
        <p>
          Once a booking is confirmed, the client gets a confirmation email with a check-in
          code, and a reminder email the day before. There's more on cutting missed
          appointments in{" "}
          <Link to="/guides/reduce-no-shows-appointment-reminders" className="text-primary underline">
            the no-show playbook
          </Link>
          .
        </p>

        <h2>4. Add it to your website too</h2>
        <p>
          If you have your own website, you can embed the same booking widget there with one
          snippet, so clients get the same booking experience wherever they find you.
        </p>

        <h2>Putting it together</h2>
        <p>
          One link in your bio, stories and WhatsApp status, a QR poster where people wait,
          and a quick reply with the link whenever a DM comes in. Your clients book
          themselves, and you get back to the work in front of you.
        </p>
      </>
    ),
  },
  {
    slug: "cancellation-policy-for-appointments",
    title: "How to write a cancellation policy for appointments (with examples)",
    description:
      "A clear cancellation policy protects your time without putting clients off. How to choose the notice period, what to do with deposits, wording you can copy, and how BookSuite applies it automatically.",
    datePublished: "2026-11-07",
    readTime: "5 min read",
    body: (
      <>
        <p>
          Every appointment business needs a cancellation policy, even a one-person one.
          Without one, a late cancellation is an awkward conversation. With one, it's just
          the rule everyone agreed to when they booked. A good policy is short, fair and
          shown before the client books.
        </p>

        <h2>1. Pick a notice period</h2>
        <p>
          The notice period is how far ahead a client can cancel without losing anything.
          To choose it, ask how long you need to fill a slot that comes free.
        </p>
        <ul>
          <li>
            <strong>Short appointments you can easily refill</strong> (a trim, a nail
            infill): 24 hours is common.
          </li>
          <li>
            <strong>Long or high-value appointments</strong> (a colour, a tattoo session,
            a full groom): 48 hours gives you a realistic chance to rebook the time.
          </li>
          <li>
            <strong>Keep one rule for everyone.</strong> Different rules for different
            services are hard to explain and easy to forget.
          </li>
        </ul>

        <h2>2. Decide what happens to the deposit</h2>
        <p>
          A policy only has teeth if there's money involved, which is why most businesses
          pair it with a deposit. A simple, common approach: cancel in good time and get
          everything back; cancel late and the deposit is kept. Keep the deposit small
          enough that genuine clients don't hesitate. Roughly 15% to 25% of the price is a
          sensible range. For more on amounts and wording, see our guide to{" "}
          <Link to="/guides/how-to-take-deposits-for-appointments" className="text-primary underline">
            taking deposits for appointments
          </Link>
          .
        </p>

        <h2>3. Write it in one or two sentences</h2>
        <p>Clients read policies on a phone, in a hurry. Two sentences are enough:</p>
        <p>
          <em>"Free cancellation up to 24 hours before your appointment. Cancel later than that and your £10 deposit is non-refundable."</em>
        </p>
        <p>If you take full payment up front, say what's kept:</p>
        <p>
          <em>"Free cancellation up to 48 hours before your appointment. Cancel later than that and you'll be refunded everything except the £20 deposit."</em>
        </p>

        <h2>4. Show it before they book, and again after</h2>
        <p>
          A policy nobody saw before booking feels like a trap. Put it on your booking page
          next to the payment step, and repeat it in the confirmation email so there's no
          argument later.
        </p>

        <h2>5. Make cancelling and rescheduling easy</h2>
        <p>
          It sounds backwards, but making cancellation easy protects you. A client who can
          cancel in two taps a day early gives you time to refill the slot. One who has to
          ring you often just doesn't turn up. Let clients move a booking themselves, and
          you keep the appointment instead of losing it. There's more on cutting missed
          appointments in{" "}
          <Link to="/guides/reduce-no-shows-appointment-reminders" className="text-primary underline">
            the no-show playbook
          </Link>
          .
        </p>

        <h2>6. Be human about exceptions</h2>
        <p>
          Illness and emergencies happen. Waiving the fee for a regular client once in a
          while costs little and earns loyalty. The policy is there for the people who
          repeatedly cancel late, not to punish everyone else.
        </p>

        <h2>How BookSuite handles it</h2>
        <p>
          In BookSuite you set your notice period once: Settings → Bookings &amp; payments →
          Cancellation policy. BookSuite then writes the policy line for you. Clients see
          it when they book and again in their confirmation email. They can cancel from
          the secure link in that email, or cancel and reschedule from My bookings. Before
          they confirm a cancellation, they see exactly what will be refunded. Refunds
          happen automatically: cancel before the cut-off and they get everything back;
          cancel later and the deposit is kept, with anything paid above it refunded.{" "}
          <Link to="/pricing" className="text-primary underline">
            See pricing
          </Link>{" "}
          or{" "}
          <Link to="/auth?mode=signup" className="text-primary underline">
            start a 30-day free trial
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    slug: "staff-rota-for-salons-and-barbershops",
    title: "How to plan a staff rota for a small salon or barbershop",
    description:
      "A simple way to plan a weekly rota for a small salon or barbershop: set a regular week, handle one-off changes and holidays, and make sure bookings only go to people who are working.",
    datePublished: "2026-11-09",
    readTime: "5 min read",
    body: (
      <>
        <p>
          Once more than one person takes appointments, the rota stops fitting in your
          head. A group chat and a spreadsheet work for a while, until a client books
          with someone who's on holiday. Here's a simple way to plan a rota that stays
          right without daily admin.
        </p>

        <h2>1. Start with a regular week</h2>
        <p>
          Most small teams work roughly the same pattern every week. Write that down
          first: which days each person works and their usual hours. Treat it as the
          default that repeats until you change it, instead of building every week from
          scratch.
        </p>

        <h2>2. Change single days, not the pattern</h2>
        <p>
          Swaps, a late start, an extra Saturday: change that one day and leave the
          regular week alone. Next week goes back to normal on its own, and nobody has
          to remember to undo anything.
        </p>

        <h2>3. Cover your busiest times first</h2>
        <p>
          Look at when bookings actually come in. For most salons and barbers that's
          evenings and Saturdays. Cover those first, then fill quieter weekday mornings,
          and stagger breaks so a chair is never empty at the busiest hour.
        </p>

        <h2>4. Keep holidays in one place</h2>
        <p>
          Holidays cause most rota problems. Agree how many days each person gets. Ask
          for requests in writing, not in passing. Approve them in one place, so
          everyone can see who's off and how many days they have left.
        </p>

        <h2>5. Only let clients book people who are working</h2>
        <p>
          Your rota and your booking system should agree. If a client can book a stylist
          on their day off, the rota is only half done. Bookings should follow who is
          actually on shift.
        </p>

        <h2>6. Let the team see their own week</h2>
        <p>
          Everyone should be able to see their upcoming shifts and holiday balance
          without asking you. It saves messages and avoids "I didn't know I was in".
        </p>

        <h2>How BookSuite handles it</h2>
        <p>
          In BookSuite you set each person's usual week once, on the Shifts page: the
          days they work and their hours. It repeats with no end date, and you click a
          single day to make a one-off change. You can give the same hours to several days at
          once, and save shifts you use a lot, like Early or Late, to add them in one
          tap. Staff join your business with your
          company code. Each gets their own view of today's bookings, their upcoming
          shifts and their holiday balance, and they request time off for you to
          approve. When you assign a booking, BookSuite shows who is working, off or on
          holiday, and it can also assign bookings automatically. Silver includes 3
          staff, Gold 10 and Platinum unlimited.{" "}
          <Link to="/pricing" className="text-primary underline">
            See pricing
          </Link>{" "}
          or{" "}
          <Link to="/auth?mode=signup" className="text-primary underline">
            start a 30-day free trial
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    slug: "take-bookings-without-a-website",
    title: "How to take online bookings without a website",
    description:
      "No website? You can still take bookings and deposits online. How to use a booking page as your website, what to put on it, and where to share the link so clients book themselves.",
    datePublished: "2026-11-13",
    readTime: "5 min read",
    body: (
      <>
        <p>
          Plenty of good small businesses have no website. Clients find them through
          word of mouth, Instagram or Google Maps, and bookings happen by phone and
          message. That works until you're answering "any space Thursday?" at 11pm.
          You don't need to build a website to fix it. A booking page does the one job
          you actually need online: let people see when you're free and book.
        </p>

        <h2>1. Use a booking page as your website</h2>
        <p>
          A booking page is a single web page with your details and a live calendar.
          Clients open the link, pick a time and book, with no app to download and no
          account to create. For most appointment businesses it covers what a website
          would: who you are, where you are, and how to book.
        </p>
        <p>
          Every BookSuite business gets its own booking page. It shows your business
          name, the type of business, your address and phone number, and your star
          rating once clients start leaving reviews.
        </p>

        <h2>2. Set it up to answer the usual questions</h2>
        <p>
          Most booking messages ask the same things: when are you open, what do you
          offer, how long does it take, what does it cost. Set the page up once and it
          answers them for you.
        </p>
        <ul>
          <li>
            <strong>Opening hours:</strong> clients can only book when you're open.
          </li>
          <li>
            <strong>Services:</strong> list what you offer, with how long each one
            takes, so nobody books a 30-minute slot for a two-hour job.
          </li>
          <li>
            <strong>Breathing room:</strong> add a gap between appointments, and
            choose how far ahead people can book.
          </li>
          <li>
            <strong>Your cancellation policy:</strong> show it before people book. Our
            guide to{" "}
            <Link to="/guides/cancellation-policy-for-appointments" className="text-primary underline">
              writing a cancellation policy
            </Link>{" "}
            has wording you can copy.
          </li>
        </ul>

        <h2>3. Decide how clients pay</h2>
        <p>
          Taking a payment when someone books is what turns "I'll probably come" into
          a real appointment. In BookSuite you choose a deposit (from £10), the full
          price, or let the client choose. Clients save a card when they book, and
          it's only charged when you accept the request. Our guide to{" "}
          <Link to="/guides/how-to-take-deposits-for-appointments" className="text-primary underline">
            taking deposits for appointments
          </Link>{" "}
          covers amounts and wording.
        </p>

        <h2>4. Put the link where people already find you</h2>
        <p>
          The page only works if people see the link. Put it everywhere you already
          are:
        </p>
        <ul>
          <li>
            <strong>Your Google Business Profile:</strong> add it as your website or
            booking link, so people who find you on Google Maps can book straight
            away.
          </li>
          <li>
            <strong>Instagram, TikTok and Facebook:</strong> in your bio and on your
            page. There's more in our guide to{" "}
            <Link to="/guides/take-bookings-from-instagram" className="text-primary underline">
              taking bookings from Instagram
            </Link>
            .
          </li>
          <li>
            <strong>WhatsApp and texts:</strong> when someone messages asking for a
            time, reply with the link.
          </li>
          <li>
            <strong>In person:</strong> BookSuite's Share kit makes a QR code and a
            printable counter poster, so clients can book their next visit before they
            leave.
          </li>
        </ul>

        <h2>5. Let the emails do the follow-up</h2>
        <p>
          Once you accept a booking, BookSuite emails the client a confirmation with a
          check-in code, then a reminder the day before. Clients get a secure link to
          cancel or reschedule themselves, and you get an email for every new booking.
          No chasing, no "just checking you're still OK for tomorrow".
        </p>

        <h2>6. If you build a website later</h2>
        <p>
          Nothing is wasted. The same booking widget can go on a website with one
          snippet, so clients get the same booking experience wherever they find you.
        </p>

        <h2>How BookSuite handles it</h2>
        <p>
          Sign up, connect your Stripe account so payments go to your bank, add your
          hours and services, choose your deposit, and copy your link from the Share
          kit.{" "}
          <Link to="/pricing" className="text-primary underline">
            See pricing
          </Link>{" "}
          or{" "}
          <Link to="/auth?mode=signup" className="text-primary underline">
            start a 30-day free trial
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    slug: "get-clients-to-rebook",
    title: "How to get clients to rebook (without chasing them)",
    description:
      "Most lost clients don't leave, they just forget to book again. How to get regulars back in the diary: book the next visit before they leave, make rebooking one tap, and send a friendly reminder when they've gone quiet.",
    datePublished: "2026-11-14",
    readTime: "4 min read",
    body: (
      <>
        <p>
          Winning a new client takes effort. Keeping one mostly takes remembering.
          Most clients who drift away haven't found someone better. Life got busy and
          they never got round to booking again. A few simple habits bring most of
          them back without you chasing anyone.
        </p>

        <h2>1. Book the next visit before they leave</h2>
        <p>
          The easiest rebooking happens in the chair. When a client is happy and
          you're both looking at the diary, suggest the next date: "Same again in five
          weeks?" Most regulars know roughly how often they come, so it takes ten
          seconds.
        </p>
        <p>
          If they'd rather check their own calendar, point them to the QR poster by
          the counter so they can book from their phone before they walk out.
        </p>

        <h2>2. Make rebooking one tap</h2>
        <p>
          Every extra step loses people. If rebooking means sending a message and
          waiting for a reply, plenty of clients will put it off. With BookSuite,
          clients get a secure link in their emails to cancel, reschedule or book
          again, and your booking link can sit in your Instagram bio and WhatsApp
          status. There's more on that in our guide to{" "}
          <Link to="/guides/take-bookings-from-instagram" className="text-primary underline">
            taking bookings from Instagram
          </Link>
          .
        </p>

        <h2>3. Send a friendly nudge when someone goes quiet</h2>
        <p>
          Some clients will still drift. A short, friendly email after a quiet spell
          brings back a surprising number of them. It works best when it's personal
          and easy to act on: mention their last visit and give them one button to
          book.
        </p>
        <ul>
          <li>
            <strong>Pick the right gap.</strong> Base it on how often people usually
            come back. Around six to eight weeks suits a lot of hair and beauty work;
            a regular trim might be shorter, a seasonal service longer.
          </li>
          <li>
            <strong>Keep it warm, not salesy.</strong> "It's been a while, we'd love
            to see you again" works better than a hard sell.
          </li>
          <li>
            <strong>Don't overdo it.</strong> One reminder is a nudge. Several start
            to feel like pressure.
          </li>
        </ul>

        <h2>4. Keep the slots worth coming back for</h2>
        <p>
          If clients can never get a time that suits them, they'll book somewhere
          else. Watch which days fill up first and put your hours where the demand is.
          A waitlist helps too: when a full day has a cancellation, the people waiting
          hear about it first. For more on cutting the gaps, see{" "}
          <Link to="/guides/reduce-no-shows-appointment-reminders" className="text-primary underline">
            the no-show playbook
          </Link>
          .
        </p>

        <h2>5. Ask happy clients for a review</h2>
        <p>
          Clients who've just had a good visit are the ones most likely to come back
          and to recommend you. Asking for a quick review after the appointment keeps
          you in their mind and helps new clients find you.
        </p>

        <h2>How BookSuite handles it</h2>
        <p>
          Turn on Rebooking Reminders in Settings → Notifications and choose how many
          quiet days to wait (60 by default). BookSuite then emails clients whose last
          appointment was that long ago, mentioning what they had and when, with a
          link straight to your booking page. Each client gets at most one every 90
          days, and never if they've unsubscribed. Rebooking reminders are included on
          every plan. Review requests and the waitlist come with Gold and Platinum.{" "}
          <Link to="/pricing" className="text-primary underline">
            See pricing
          </Link>{" "}
          or{" "}
          <Link to="/auth?mode=signup" className="text-primary underline">
            start a 30-day free trial
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    slug: "get-more-reviews",
    title: "How to get more reviews from happy clients",
    description:
      "Reviews win new clients, but most happy customers never leave one unless you ask. When to ask, how to make it easy, and how to answer the reviews you get.",
    datePublished: "2026-11-16",
    readTime: "4 min read",
    body: (
      <>
        <p>
          When someone finds you for the first time, reviews are what they check
          before they book. The problem is that happy clients rarely leave one on
          their own. Unhappy ones are more motivated. The fix is simple: ask
          everyone, at the right moment, and make it take seconds.
        </p>

        <h2>1. Ask while the visit is fresh</h2>
        <p>
          The best time to ask is within a day of the appointment, while the client
          still remembers how good they felt walking out. Wait a few weeks and the
          moment has gone.
        </p>

        <h2>2. Make it take seconds</h2>
        <p>
          Every extra step loses reviews. No logins, no forms to fill in, no hunting
          for the right page. A single link that opens straight to the stars works
          best, with a comment box people can skip if they're busy.
        </p>

        <h2>3. Ask everyone, not just the regulars you like</h2>
        <p>
          Picking who to ask makes your reviews look too good to be true, and clients
          notice. Ask every client after every visit. Most will be happy, and the odd
          middling one makes the rest more believable.
        </p>

        <h2>4. Reply to every review</h2>
        <p>
          A short, personal reply shows new clients that a real person runs the
          business. Thank people for good reviews by name and mention what they had
          done. If a review is critical, stay calm, say sorry for the experience and
          offer to put it right. Never argue in public.
        </p>

        <h2>5. Ask in person too</h2>
        <p>
          A quick "If you were happy today, a review really helps us" at the end of an
          appointment goes a long way, especially when the client knows an email with
          a link is coming.
        </p>

        <h2>How BookSuite handles it</h2>
        <p>
          On Gold and Platinum, BookSuite emails each client the day after their
          appointment and asks them to rate their visit. They tap one to five stars
          and can add a comment, with no account needed. Each booking gets one
          request. You see every review in your dashboard and can reply to each one,
          and your star rating and number of reviews show at the top of your booking
          page. You can switch review requests off in Settings → Notifications at any
          time. Reviews in BookSuite sit on your booking page, so if you also want
          Google reviews, ask for those separately.{" "}
          <Link to="/pricing" className="text-primary underline">
            See pricing
          </Link>{" "}
          or{" "}
          <Link to="/auth?mode=signup" className="text-primary underline">
            start a 30-day free trial
          </Link>
          .
        </p>
      </>
    ),
  },
];

const GuideDetail = () => {
  const { slug } = useParams<{ slug: string }>();
  const guide = GUIDES.find((g) => g.slug === slug);

  if (!guide) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <SEO title="Guide not found — BookSuite" description="This guide doesn't exist." path={`/guides/${slug}`} noIndex />
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-4">Guide not found</h1>
            <Button asChild><Link to="/">Back to home</Link></Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const currentIndex = GUIDES.findIndex((g) => g.slug === guide.slug);
  const moreGuides = [1, 2, 3].map(
    (offset) => GUIDES[(currentIndex + offset) % GUIDES.length],
  );

  const url = `https://booksuite.online/guides/${guide.slug}`;
  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.description,
    datePublished: guide.datePublished,
    author: { "@type": "Organization", name: "BookSuite" },
    publisher: {
      "@type": "Organization",
      name: "BookSuite",
      logo: { "@type": "ImageObject", url: "https://booksuite.online/icon-512.png" },
    },
    mainEntityOfPage: url,
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://booksuite.online/" },
      { "@type": "ListItem", position: 2, name: "Guides", item: "https://booksuite.online/guides" },
      { "@type": "ListItem", position: 3, name: guide.title, item: url },
    ],
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEO title={`${guide.title} — BookSuite`} description={guide.description} path={`/guides/${guide.slug}`} />
      <JsonLd data={[articleLd, breadcrumbLd]} />
      <Navbar />
      <main className="flex-1">
        <header className="border-b border-border bg-secondary">
          <Container className="py-12 md:py-20">
            <div className="mx-auto max-w-[70ch]">
              <Link to="/guides" className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-deep hover:underline">
                <ArrowLeft size={16} aria-hidden="true" /> All guides
              </Link>
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">{guide.readTime}</p>
              <h1 className="text-balance-safe text-[2rem] font-extrabold leading-[1.1] tracking-[-0.03em] text-foreground md:text-5xl">{guide.title}</h1>
              <p className="mt-5 text-lg leading-8 text-muted-foreground">{guide.description}</p>
            </div>
          </Container>
        </header>
        <Container className="py-14 md:py-20">
          <article className="mx-auto max-w-[70ch]">
            <div className="guide-prose">
              {guide.body}
            </div>
          </article>

          <section className="mx-auto mt-16 max-w-[1000px]" aria-label="More guides">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">More guides</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-3">
              {moreGuides.map((g) => (
                <Link key={g.slug} to={`/guides/${g.slug}`} className="lp-card group block p-6 transition-colors hover:border-primary/50">
                  <p className="text-xs text-muted-foreground">{g.readTime}</p>
                  <p className="mt-2 font-semibold leading-snug text-foreground group-hover:text-brand-deep">{g.title}</p>
                </Link>
              ))}
            </div>
          </section>

          <div className="mt-16 md:mt-24">
            <CtaCard title="Try BookSuite free for 30 days" note="All the features above. 30-day free trial; card required, cancel before it ends." buttonLabel="Start free trial" />
          </div>
        </Container>
      </main>
      <Footer />
    </div>
  );
};

export default GuideDetail;
export { GUIDES };
