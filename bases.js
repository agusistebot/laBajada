/**
 * Ventana de "Términos y condiciones" (bases del sorteo).
 * Se abre con el link debajo del formulario y se cierra con la ✕, con la tecla Esc
 * o tocando el fondo oscuro.
 */
(function () {
  const link = document.getElementById('basesLink');
  const ventana = document.getElementById('basesDialog');
  const botonCerrar = document.getElementById('basesCerrar');
  if (!link || !ventana || !botonCerrar) return;

  function abrir() {
    if (typeof ventana.showModal === 'function') {
      ventana.showModal();
    } else {
      ventana.setAttribute('open', ''); // navegadores muy viejos sin <dialog>
    }
    ventana.querySelector('.bases-body').scrollTop = 0;
  }

  function cerrar() {
    if (typeof ventana.close === 'function') {
      ventana.close();
    } else {
      ventana.removeAttribute('open');
    }
  }

  link.addEventListener('click', abrir);
  botonCerrar.addEventListener('click', cerrar);

  // Tocar el fondo oscuro (fuera de la ventana) la cierra
  ventana.addEventListener('click', e => {
    if (e.target === ventana) cerrar();
  });

  // Con la ventana abierta, la rueda del mouse solo mueve el texto de las bases
  // (no abre ni cierra el formulario que está detrás).
  ventana.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
})();
