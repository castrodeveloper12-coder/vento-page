// Calculadora de precio de venta y ganancia de Vueltito.
// - Todo se calcula en el teléfono: no manda nada a internet.
// - Entiende los números como los escribe cada país: "1.500" son mil quinientos
//   y "25.50" o "25,50" son veinticinco con cincuenta.
// - Redondea hacia arriba a lo que se cobra en cada país ($50 en Colombia,
//   $10 en Chile, 50 centavos en México...), para no perder ganancia.
// - Los números quedan en la dirección: el enlace que se manda por WhatsApp
//   abre la misma cuenta.
// - La página exige Trusted Types: aquí no hay innerHTML, solo textContent.
(function () {
  var form = document.getElementById("calc");
  if (!form) return;

  // Cómo se escriben los precios, a cuánto se redondea y el costo de ejemplo
  var PAISES = {
    co: { simbolo: "$", miles: ".", decimal: ",", decimales: 0, paso: 50, ejemplo: 1500 },
    cl: { simbolo: "$", miles: ".", decimal: ",", decimales: 0, paso: 10, ejemplo: 890 },
    mx: { simbolo: "$", miles: ",", decimal: ".", decimales: 2, paso: 0.5, ejemplo: 20 },
    pe: { simbolo: "S/ ", miles: ",", decimal: ".", decimales: 2, paso: 0.1, ejemplo: 2.5 },
    "do": { simbolo: "RD$", miles: ",", decimal: ".", decimales: 2, paso: 5, ejemplo: 40 },
    otro0: { simbolo: "", miles: ".", decimal: ",", decimales: 0, paso: 10, ejemplo: 1500 },
    otro2: { simbolo: "", miles: ",", decimal: ".", decimales: 2, paso: 0.05, ejemplo: 2 }
  };

  var porId = function (id) { return document.getElementById(id); };
  var campos = {
    pais: porId("pais"),
    costo: porId("costo"),
    caja: porId("caja"),
    ganancia: porId("ganancia"),
    redondear: porId("redondear")
  };
  var salida = {
    resultado: porId("resultado"),
    precio: porId("r-precio"),
    exacto: porId("r-exacto"),
    costo: porId("r-costo"),
    ganUnidad: porId("r-gan-unidad"),
    filaGanUnidad: porId("f-gan-unidad"),
    filaVentaCaja: porId("f-venta-caja"),
    ventaCajaTexto: porId("r-venta-caja-texto"),
    ventaCaja: porId("r-venta-caja"),
    filaGanCaja: porId("f-gan-caja"),
    ganCajaTexto: porId("r-gan-caja-texto"),
    ganCaja: porId("r-gan-caja"),
    nota: porId("r-nota"),
    anuncio: porId("r-anuncio"),
    error: porId("r-error"),
    wa: porId("r-wa"),
    paso: porId("paso"),
    simbolo: porId("simbolo")
  };
  var reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var elegido = function (nombre) {
    var r = form.querySelector('input[name="' + nombre + '"]:checked');
    return r ? r.value : "";
  };
  // Solo con valores conocidos: nunca se arma un selector con texto de la dirección
  var marcar = function (nombre, valor, permitidos) {
    if (permitidos.indexOf(valor) === -1) return;
    var r = form.querySelector('input[name="' + nombre + '"][value="' + valor + '"]');
    if (r) r.checked = true;
  };

  // "1.890" y "1,890" son miles; "25.50", "25,50" y "2,5" llevan decimales;
  // "1.890,50" y "1,890.50": el último signo es el de los decimales
  function leerNumero(texto) {
    var t = String(texto || "").replace(/[^\d.,]/g, "");
    if (!/\d/.test(t)) return NaN;
    var sep = Math.max(t.lastIndexOf("."), t.lastIndexOf(","));
    if (sep === -1) return parseFloat(t);
    var signo = t.charAt(sep);
    var otro = signo === "." ? "," : ".";
    var veces = t.split(signo).length - 1;
    var cifrasDespues = t.length - sep - 1;
    var esDecimal;
    if (t.indexOf(otro) !== -1) esDecimal = true;
    else if (veces > 1) esDecimal = false;
    else esDecimal = cifrasDespues !== 3;
    if (!esDecimal) return parseFloat(t.replace(/[.,]/g, ""));
    var entero = t.slice(0, sep).replace(/[.,]/g, "");
    return parseFloat((entero || "0") + "." + t.slice(sep + 1));
  }

  function formatoNumero(n, p, decimales) {
    var fijo = Math.abs(n).toFixed(decimales);
    var partes = fijo.split(".");
    var entero = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, p.miles);
    var signo = n < 0 && Number(fijo) !== 0 ? "−" : "";
    return signo + entero + (decimales ? p.decimal + partes[1] : "");
  }

  function plata(n, p) {
    var texto = formatoNumero(n, p, p.decimales);
    if (texto.charAt(0) === "−") return "−" + p.simbolo + texto.slice(1);
    return p.simbolo + texto;
  }

  // 30 → "30%"; 23,08 → "23,1%" en Colombia y "23.1%" en México
  function porciento(n, p) {
    var redondo = Math.round(n * 10) / 10;
    return formatoNumero(redondo, p, redondo % 1 === 0 ? 0 : 1) + "%";
  }

  // Para escribir un número en un campo: sin decimales si es entero; la plata
  // con centavos lleva los dos ("2.50") y el porcentaje solo los que tiene ("12,5")
  function numeroParaCampo(n, p, esPlata) {
    if (n % 1 === 0) return formatoNumero(n, p, 0);
    if (esPlata && p.decimales === 2) return formatoNumero(n, p, 2);
    return formatoNumero(n, p, 2).replace(/0$/, "");
  }

  function redondearArriba(n, paso, decimales) {
    return Number((Math.ceil(n / paso - 1e-9) * paso).toFixed(decimales));
  }

  function mostrarError(mensaje) {
    salida.error.hidden = !mensaje;
    salida.error.textContent = mensaje;
    salida.resultado.classList.toggle("is-error", !!mensaje);
  }

  var usado = false;
  var costoTocado = false;
  var temporizadorDireccion;
  var temporizadorAnuncio;

  function calcular() {
    var p = PAISES[campos.pais.value] || PAISES.co;
    var costo = leerNumero(campos.costo.value);
    var tipo = elegido("tipo") === "caja" ? "caja" : "unidad";
    var unidades = Math.floor(leerNumero(campos.caja.value));
    var ganancia = leerNumero(campos.ganancia.value);
    var modo = elegido("modo") === "venta" ? "venta" : "costo";
    var redondear = campos.redondear.checked;

    salida.simbolo.textContent = p.simbolo.trim();
    salida.paso.textContent = plata(p.paso, p);

    var error = "";
    if (!(costo > 0)) error = "Escribe cuánto te costó.";
    else if (!(unidades >= 1)) error = "Escribe cuántas unidades trae la caja. Si lo compras suelto, pon 1.";
    else if (!(ganancia >= 0)) error = "Escribe cuánto le quieres ganar.";
    else if (modo === "venta" && ganancia >= 100) error = "Sobre el precio de venta, la ganancia tiene que ser menor que 100%.";
    else if (ganancia > 1000) error = "Revisa el porcentaje: es más de 1000%.";
    mostrarError(error);
    if (error) {
      salida.wa.hidden = true;
      return;
    }
    salida.wa.hidden = false;

    var costoUnidad = tipo === "caja" ? costo / unidades : costo;
    var exacto = modo === "costo" ? costoUnidad * (1 + ganancia / 100) : costoUnidad / (1 - ganancia / 100);
    var precio = redondear ? redondearArriba(exacto, p.paso, p.decimales) : Number(exacto.toFixed(p.decimales));
    var ganUnidad = precio - costoUnidad;
    var ganCaja = ganUnidad * unidades;
    var hayCaja = unidades > 1;

    salida.precio.textContent = plata(precio, p);
    var exactoTexto = plata(exacto, p);
    salida.exacto.hidden = exactoTexto === plata(precio, p);
    salida.exacto.textContent = "Sin redondear: " + exactoTexto;
    salida.costo.textContent = plata(costoUnidad, p);
    salida.ganUnidad.textContent = plata(ganUnidad, p);

    // Con una sola unidad no hay caja: la fila de lo que ganas por unidad es el total
    salida.filaVentaCaja.hidden = !hayCaja;
    salida.filaGanCaja.hidden = !hayCaja;
    salida.filaGanUnidad.classList.toggle("total", !hayCaja);
    salida.ventaCajaTexto.textContent = "Vendes la caja de " + unidades + " en";
    salida.ventaCaja.textContent = plata(precio * unidades, p);
    salida.ganCajaTexto.textContent = "Ganas por caja de " + unidades;
    salida.ganCaja.textContent = plata(ganCaja, p);

    var sobreCosto = ganUnidad / costoUnidad * 100;
    var sobreVenta = precio > 0 ? ganUnidad / precio * 100 : 0;
    salida.nota.textContent = "Con ese precio ganas el " + porciento(sobreCosto, p) +
      " sobre lo que te costó, que es el " + porciento(sobreVenta, p) + " del precio de venta.";

    // El mensaje para WhatsApp y la dirección con los mismos números
    var consulta = new URLSearchParams({
      pais: campos.pais.value,
      // Con dos decimales como máximo: "1234.567" se leería como miles al volver
      costo: String(Number(costo.toFixed(2))),
      tipo: tipo,
      caja: String(unidades),
      ganancia: String(Number(ganancia.toFixed(2))),
      modo: modo,
      redondear: redondear ? "1" : "0"
    }).toString();
    var enlace = location.origin + location.pathname + "?" + consulta;
    var cuesta = tipo === "caja"
      ? "Si la caja de " + unidades + " me cuesta " + plata(costo, p)
      : "Si me cuesta " + plata(costo, p);
    var forma = modo === "costo" ? " sobre el costo" : " sobre el precio de venta";
    var mensaje = cuesta + " y le gano el " + porciento(ganancia, p) + forma +
      ", lo vendo a " + plata(precio, p) + ". Gano " + plata(ganUnidad, p) + " por unidad" +
      (hayCaja ? " y " + plata(ganCaja, p) + " por caja de " + unidades : "") + ".";
    salida.wa.setAttribute("href", "https://wa.me/?text=" + encodeURIComponent(mensaje + "\nCalcula el tuyo aquí: " + enlace));

    if (usado) {
      clearTimeout(temporizadorDireccion);
      temporizadorDireccion = setTimeout(function () {
        try { history.replaceState(null, "", location.pathname + "?" + consulta); } catch (e) { /* sin historial, igual calcula */ }
      }, 400);
    }

    // Para lector de pantalla: un resumen corto cuando se deja de escribir
    clearTimeout(temporizadorAnuncio);
    temporizadorAnuncio = setTimeout(function () {
      salida.anuncio.textContent = "Véndelo a " + plata(precio, p) + ". Ganas " + plata(ganUnidad, p) + " por unidad.";
    }, 900);
  }

  function cambiarPais() {
    var p = PAISES[campos.pais.value] || PAISES.co;
    // Si todavía no escribió su costo, el ejemplo cambia a la moneda del país
    if (!costoTocado) campos.costo.value = numeroParaCampo(p.ejemplo, p, true);
  }

  form.addEventListener("input", function (e) {
    if (e.target === campos.costo) costoTocado = true;
    if (e.target === campos.pais) cambiarPais();
    usado = true;
    calcular();
  });

  form.addEventListener("change", function (e) {
    if (e.target === campos.pais) cambiarPais();
    usado = true;
    calcular();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    usado = true;
    calcular();
    var caja = salida.resultado.getBoundingClientRect();
    if (caja.top > window.innerHeight * 0.6 || caja.bottom < 0) {
      salida.resultado.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
    }
  });

  // Al abrir: los números de la dirección (si llegó por un enlace compartido)
  // o, si no, el país según el idioma del teléfono
  var params = new URLSearchParams(location.search);
  var paisUrl = params.get("pais");
  if (paisUrl && Object.prototype.hasOwnProperty.call(PAISES, paisUrl)) {
    campos.pais.value = paisUrl;
  } else {
    var idiomas = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < idiomas.length; i++) {
      var m = /^es-(co|cl|mx|pe|do)$/i.exec(idiomas[i]);
      if (m) { campos.pais.value = m[1].toLowerCase(); break; }
    }
  }
  var pais = PAISES[campos.pais.value] || PAISES.co;

  var costoUrl = leerNumero(params.get("costo"));
  if (costoUrl > 0) {
    campos.costo.value = numeroParaCampo(costoUrl, pais, true);
    costoTocado = true;
  } else {
    campos.costo.value = numeroParaCampo(pais.ejemplo, pais, true);
  }
  marcar("tipo", params.get("tipo"), ["unidad", "caja"]);
  var cajaUrl = Math.floor(leerNumero(params.get("caja")));
  if (cajaUrl >= 1 && cajaUrl <= 10000) campos.caja.value = String(cajaUrl);
  var gananciaUrl = leerNumero(params.get("ganancia"));
  if (gananciaUrl >= 0 && gananciaUrl <= 1000) campos.ganancia.value = numeroParaCampo(gananciaUrl, pais, false);
  marcar("modo", params.get("modo"), ["costo", "venta"]);
  if (params.get("redondear") === "0") campos.redondear.checked = false;

  calcular();
})();
