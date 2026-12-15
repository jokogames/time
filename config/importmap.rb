# The libraries are named "#lib/..." because Node, which runs their tests, resolves such names
# through package.json's "imports", as the browser does through this map.
pin "application"
pin_all_from "app/javascript/lib", under: "#lib", to: "lib"
pin_all_from "app/javascript/pages", under: "pages", preload: false
