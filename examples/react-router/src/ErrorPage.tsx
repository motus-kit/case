import { Link } from "react-router";

/** What a route shows when its loader throws: a 404, or anything else. */
export function ErrorPage({ status, message }: { status?: number; message: string }) {
  return (
    <div className="error" role="alert">
      <h1>{status === 404 ? "Not found" : "Something went wrong"}</h1>
      <p>{message}</p>
      <Link to="/">Back to the shop</Link>
    </div>
  );
}
