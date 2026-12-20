import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Details, Preview } from "../components/Invite";

export default function CreateParty({ details, setDetails }) {
  const navigate = useNavigate();

  function openEditor(event) {
    event.preventDefault();
    navigate("/studio", { state: details });
  }

  return (
    <div className="split create">
      <form onSubmit={openEditor}>
        <h1>
          Create a party
          <svg viewBox="0 0 42 40" aria-hidden="true">
            <path
              d="M4 18L9 2M15 24L32 8M21 35L39 31"
              fill="none"
              stroke="currentColor"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        </h1>
        <p className="intro">Pick a theme, then personalize your invite in the editor.</p>
        <Details details={details} setDetails={setDetails} />
        <button className="primary">
          Create invite <ArrowRight />
        </button>
      </form>
      <Preview details={details} />
    </div>
  );
}
