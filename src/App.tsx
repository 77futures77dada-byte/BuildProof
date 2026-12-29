import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ThemeRoot } from './components/ui/ThemeRoot'
import { AppLoading } from './components/AppLoading'
import { PageTitle } from './components/PageTitle'
import { LEGAL_ALIASES, LEGAL_DOC_IDS, LEGAL_PATHS } from './features/legal/paths'

// The public landing and the signed-in app are separate chunks: visitors on `/`
// never download Supabase or the app screens.
const LandingPage = lazy(() => import('./features/landing/LandingPage').then((m) => ({ default: m.LandingPage })))
// «Taotle ligipääsu»: where every «Alusta» goes while sign-up is closed (QA 2027-01).
const AccessPage = lazy(() => import('./features/landing/AccessPage').then((m) => ({ default: m.AccessPage })))
const AuthenticatedRoutes = lazy(() => import('./routes/AuthenticatedRoutes'))
// Link pages (worker / client by link): no AuthProvider, no Supabase session.
const WorkerLinkPage = lazy(() => import('./pages/WorkerLink'))
const ClientViewPage = lazy(() => import('./pages/ClientView'))
// Tingimused, Privaatsus, Andmetöötlus, Kontakt: public, no Supabase (QA 2027-01 R1-2).
const LegalPage = lazy(() => import('./features/legal/LegalPage'))
const Concept = lazy(() => import('./features/concept/Concept'))
const Concept2 = lazy(() => import('./features/concept2/Concept2'))
const Concept3 = lazy(() => import('./features/concept3/Concept3'))

export default function App() {
  return <BrowserRouter>
    <ThemeRoot>
      <PageTitle />
      <Suspense fallback={<AppLoading />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          {/* English and Russian landing: own link preview (vercel.json → dist/meta), language from the path (i18n pathLocale) */}
          <Route path="/en" element={<LandingPage />} />
          <Route path="/ru" element={<LandingPage />} />
          <Route path="/access" element={<AccessPage />} />
          <Route path="/concept/*" element={<Concept />} />
          <Route path="/concept2/*" element={<Concept2 />} />
          <Route path="/concept3/*" element={<Concept3 />} />
          <Route path="/w" element={<WorkerLinkPage />} />
          <Route path="/c" element={<ClientViewPage />} />
          {LEGAL_DOC_IDS.flatMap((doc) => [LEGAL_PATHS[doc], LEGAL_ALIASES[doc]].map((path) => (
            <Route key={path} path={path} element={<LegalPage doc={doc} />} />
          )))}
          <Route path="*" element={<AuthenticatedRoutes />} />
        </Routes>
      </Suspense>
    </ThemeRoot>
  </BrowserRouter>
}
