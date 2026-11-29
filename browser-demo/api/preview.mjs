import { checked, endpoint, openTicket } from "../server/http.mjs";
import { previewCsp } from "../server/repository.mjs";
export default endpoint(async body=>({html:await checked(()=>openTicket("preview",body.preview)),
  csp:"sandbox allow-scripts; frame-ancestors 'self'; "+previewCsp}),"form");
