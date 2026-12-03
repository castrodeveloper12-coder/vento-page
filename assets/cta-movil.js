// Botón fijo para descargar, abajo en el teléfono (el CSS solo lo muestra hasta 720 px).
// - En iPhone y iPad se quita: la app todavía no está en la App Store.
// - Se esconde mientras se ve otro botón de descarga (los que llevan
//   data-cta-principal, como el del inicio de la página), para no repetirlo.
// - Sin JavaScript se ve siempre; el CSS solo lo esconde si el JavaScript corre.
(function () {
  var barra = document.querySelector(".cta-movil");
  if (!barra) return;

  var ua = navigator.userAgent || "";
  var esApple = /iPad|iPhone|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (esApple) {
    barra.hidden = true;
    return;
  }

  var principales = [].slice.call(document.querySelectorAll("[data-cta-principal]"));
  if (!principales.length || !("IntersectionObserver" in window)) {
    barra.classList.add("is-visible");
    return;
  }

  // Cuál de los botones principales está en pantalla ahora
  var enVista = principales.map(function () { return false; });
  var observador = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      enVista[principales.indexOf(e.target)] = e.isIntersecting;
    });
    var algunoVisible = enVista.some(function (v) { return v; });
    barra.classList.toggle("is-visible", !algunoVisible);
  });
  principales.forEach(function (el) { observador.observe(el); });
})();
