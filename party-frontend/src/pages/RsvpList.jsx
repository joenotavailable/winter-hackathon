import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Users } from "lucide-react";
import { api } from "../api/client";
import { Loading } from "../components/UI";
import Share from "../components/Share";

export default function RsvpList() {
  const { partyId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api
      .listRsvp(partyId)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [partyId]);
  if (!data) return <Loading error={error} />;
  const labels = { yes: "Going", maybe: "Maybe", no: "Can’t go", totalHeadcount: "Incl. guests" };
  return (
    <div className="page">
      <div className="page-head">
        <h1>Guest list</h1>
        <Share path={`/p/${partyId}`} label="Share invite" />
      </div>
      <div className="stats">
        {Object.entries(labels).map(([key, name]) => (
          <div key={key}>
            {name}
            <h2>{data.summary[key]}</h2>
          </div>
        ))}
      </div>
      {data.guests.length ? (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Response</th>
              <th>Extra guests</th>
            </tr>
          </thead>
          <tbody>
            {data.guests.map((guest) => (
              <tr key={guest.guestId}>
                <td>{guest.name}</td>
                <td>{labels[guest.status]}</td>
                <td>{guest.plusOnes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty">
          <Users />
          <h2>No responses yet</h2>
          <p>Share your invite to start collecting RSVPs.</p>
        </div>
      )}
    </div>
  );
}
