// Use the registered Express stack, not a hand-maintained list of URLs.
const crypto = require("node:crypto");
function registered(stack, parents = []) {
  return stack.flatMap(layer => {
    if (layer.route) return Object.keys(layer.route.methods).map(method => ({
      method: method.toUpperCase(), mounts: parents.map(p => p.source), path: layer.route.path,
      pattern: layer.regexp.source,
      matches(candidate, verb) {
        if (method !== "_all" && verb !== method.toUpperCase() && !(verb === "HEAD" && method === "get")) return false;
        for (const mount of parents) {
          const match = mount.exec(candidate);
          if (!match) return false;
          candidate = candidate.slice(match[0].length) || "/";
          if (!candidate.startsWith("/")) candidate = "/" + candidate;
        }
        return layer.regexp.test(candidate);
      }
    }));
    if (layer.name === "router" && layer.handle.stack) return registered(layer.handle.stack, [...parents, layer.regexp]);
    return [];
  });
}
function routeRevision(stack) {
  // Order is significant when a parameterized route can shadow a fixed path.
  const routes = registered(stack).map(({method, mounts, path, pattern}) => ({method, mounts, path, pattern}));
  return crypto.createHash("sha256").update(JSON.stringify(routes)).digest("hex").slice(0, 24);
}
module.exports = {registered, routeRevision};
