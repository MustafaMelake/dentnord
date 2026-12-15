import { ScrollWords } from "@/components/motion/scroll-words";
import { Container } from "@/components/shared/container";
import { Missing } from "@/components/shared/missing";

export function Statement({ text }: { text: string }) {
  return (
    <section className="pt-4 pb-14 sm:pt-6 sm:pb-20">
      <Container>
        {text ? (
          <ScrollWords text={text} className="max-w-[40ch] text-display-md" />
        ) : (
          <Missing field="homePage.statement" />
        )}
        <div aria-hidden className="mt-14 h-px bg-line sm:mt-20" />
      </Container>
    </section>
  );
}
