/*
 * Consentimento de cookies ANTES do Site Kit.
 *
 * ONDE COLAR: WPCode > + Adicionar snippet > "Adicionar seu código personalizado" > tipo "PHP Snippet".
 * Inserção automática, "Executar em todos os lugares" (ou "Somente no site"). Ativar, salvar e limpar o LiteSpeed.
 * Não copie a tag de abertura do PHP: o WPCode já a coloca.
 *
 * POR QUÊ: o Site Kit imprime a tag do Google (GT-TQSV2JPF e AW-11083931385) antes do "Cabeçalho e rodapé" do
 * WPCode. O padrão de consentimento de cookies-cabecalho.html chegava depois e não valia para ela. Aqui ele sai
 * na prioridade 0 do wp_head, antes de qualquer tag. O trecho do cabeçalho pode continuar onde está.
 */
add_action( 'wp_head', function () {
	?>
<script data-no-optimize="1" data-no-defer="1">
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
(function(){var ok=false;try{var v=JSON.parse(localStorage.getItem("dsouza_cookies")||"null");ok=!!(v&&v.e==="aceito"&&Date.now()-v.t<31536e6);}catch(e){}
var a=ok?"granted":"denied";gtag("consent","default",{ad_storage:a,ad_user_data:a,ad_personalization:a,analytics_storage:"granted",functionality_storage:"granted",security_storage:"granted",wait_for_update:500});gtag("set","ads_data_redaction",!ok);})();
</script>
	<?php
}, 0 );
