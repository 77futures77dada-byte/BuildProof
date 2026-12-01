import type { Locale } from '../../i18n'
import type { LandingCopy } from './copy'
import { DemoObjectSection } from './DemoObjectSection'
import { HowItWorks } from './HowItWorks'
import { DrawingsSection } from './drawings'
import { FaqSection, FounderSection, PricingSection, TrustSection } from './InfoSections'
import { ReportFlowSection } from './ReportFlowSection'
import { SignupSection } from './SignupSection'
import { ComparisonSection, FirstDaySection } from './DecisionSections'

export { Footer } from './InfoSections'

/** Every block after the hero. A separate chunk, so the first screen paints before it arrives. */
export function BelowFold({ copy, locale }: { copy: LandingCopy; locale: Locale }) {
  return (
    <>
      <HowItWorks copy={copy} locale={locale} />
      <FirstDaySection copy={copy} />
      <DrawingsSection copy={copy} />
      <DemoObjectSection copy={copy} />
      <TrustSection copy={copy} />
      <PricingSection copy={copy} />
      <ComparisonSection copy={copy} />
      <FaqSection copy={copy} />
      <FounderSection copy={copy} />
      <ReportFlowSection copy={copy} />
      <SignupSection copy={copy} />
    </>
  )
}
