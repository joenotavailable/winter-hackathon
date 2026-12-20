import { lazy, Suspense, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import CreateParty from "./pages/CreateParty";
import { defaultDetails } from "./components/Invite";
import Header from "./components/Header";
import { Loading } from "./components/UI";

const Studio = lazy(() => import("./pages/Studio"));
const HostEditor = lazy(() => import("./pages/HostEditor"));
const GuestInvite = lazy(() => import("./pages/GuestInvite"));
const Gallery = lazy(() => import("./pages/Gallery"));
const Albums = lazy(() => import("./pages/Albums"));
const RsvpList = lazy(() => import("./pages/RsvpList"));

export default function App() {
  const [draft, setDraft] = useState(defaultDetails);
  const { pathname } = useLocation();
  return (
    <>
      <Header draft={pathname === "/" ? draft : undefined} />
      <main>
        <Suspense fallback={<Loading />}>
          <Routes key={pathname}>
            <Route path="/" element={<CreateParty details={draft} setDetails={setDraft} />} />
            <Route path="/demo" element={<Gallery demo />} />
            <Route path="/studio" element={<Studio onCreate={() => setDraft(defaultDetails)} />} />
            <Route path="/edit/:partyId/studio" element={<Studio />} />
            <Route path="/edit/:partyId" element={<HostEditor />} />
            <Route path="/edit/:partyId/rsvp" element={<RsvpList />} />
            <Route path="/p/:partyId" element={<GuestInvite />} />
            <Route path="/p/:partyId/gallery" element={<Gallery />} />
            <Route path="/photos" element={<Albums />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </>
  );
}
