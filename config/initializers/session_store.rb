# Same host as jokogames.com, whose own cookies must not be touched: another name, and only under /time.
Rails.application.config.session_store :cookie_store,
  key: "_joko_time", path: "/time", expire_after: 90.days, same_site: :lax
