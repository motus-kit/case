// The routes: loaders fetch, actions write, components render. Docs cover the components.
import {
  type ActionFunctionArgs,
  data,
  isRouteErrorResponse,
  type LoaderFunctionArgs,
  Outlet,
  type RouteObject,
  useLoaderData,
  useNavigation,
  useRouteError,
} from "react-router";
import { Catalog } from "./Catalog";
import { addToCart, cartCount, getPlant, listPlants } from "./data";
import { ErrorPage } from "./ErrorPage";
import { Layout } from "./Layout";
import { PlantPage } from "./PlantPage";

function Root() {
  const navigation = useNavigation();
  return (
    <Layout cart={cartCount()} busy={navigation.state === "loading"}>
      <Outlet />
    </Layout>
  );
}

async function catalogLoader({ request }: LoaderFunctionArgs) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return { plants: await listPlants(q), q };
}

function CatalogRoute() {
  const { plants, q } = useLoaderData<typeof catalogLoader>();
  return <Catalog plants={plants} q={q} />;
}

async function plantLoader({ params }: LoaderFunctionArgs) {
  const plant = await getPlant(params.id ?? "");
  if (!plant) throw data(`There's no plant called “${params.id}”.`, { status: 404 });
  return plant;
}

async function plantAction({ params }: ActionFunctionArgs) {
  return { cart: await addToCart(params.id ?? "") };
}

function PlantRoute() {
  const plant = useLoaderData<typeof plantLoader>();
  return <PlantPage plant={plant} adding={useNavigation().state === "submitting"} />;
}

function RouteError() {
  const e = useRouteError();
  if (isRouteErrorResponse(e)) return <ErrorPage status={e.status} message={String(e.data)} />;
  return <ErrorPage message={e instanceof Error ? e.message : "Unknown error"} />;
}

export const routes: RouteObject[] = [
  {
    path: "/",
    Component: Root,
    ErrorBoundary: RouteError,
    children: [
      { index: true, loader: catalogLoader, Component: CatalogRoute },
      { path: "plants/:id", loader: plantLoader, action: plantAction, Component: PlantRoute },
    ],
  },
];
