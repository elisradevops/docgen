const proxy = require("http-proxy-middleware");

module.exports = function (app) {
  app.use(
    proxy("/jsonDocument", {
      target: "http://10.0.0.1:3000/",
    })
  );
  app.use(proxy("/minio", { target: "http://localhost:4000/" }));
};
