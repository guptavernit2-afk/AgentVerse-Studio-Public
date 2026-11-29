import { endpoint } from "../server/http.mjs";
import { planBuild } from "../server/build.mjs";
export default endpoint(planBuild);
