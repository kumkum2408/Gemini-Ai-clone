import { handleGenerate } from "../server/api.js";

export default async function generate(request, response) {
  await handleGenerate(request, response);
}
