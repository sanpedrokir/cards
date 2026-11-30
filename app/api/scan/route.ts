import { auth } from "@clerk/nextjs/server";
import { analyzeCardPhoto } from "@/lib/actions";

// Card scan as a plain API route rather than a server action, so the phone
// can send a freshly minted Clerk token in the Authorization header. A server
// action can only carry the __session cookie, which goes stale when the app
// sits in the background behind the camera / photo picker -- and then the
// request is rejected before our code runs, with nothing useful to show.
// This route is public in proxy.ts so it can answer 401 itself (instead of
// the middleware's bare 404) and the phone can show a clear status.
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Your session expired. Please reload the page." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Couldn't read the uploaded photo." }, { status: 400 });
  }

  const result = await analyzeCardPhoto(formData);
  return Response.json(result);
}
