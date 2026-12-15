require_relative "boot"

require "rails"
require "active_model/railtie"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "rails/test_unit/railtie"

Bundler.require(*Rails.groups)

# Not `Time`, which is Ruby's own.
module JokoTime
  class Application < Rails::Application
    config.load_defaults 8.1
    config.autoload_lib(ignore: %w[assets tasks])
    config.generators.system_tests = nil

    config.i18n.available_locales = %i[en fr]
    config.i18n.default_locale = :en

    # The whole site lives under /time on jokogames.com: the routes are scoped there, and so are the
    # assets, so Apache only has one path to hand over and nothing changes between here and there.
    config.assets.prefix = "/time/assets"

    # The site's shared header, footer and look (jokogames-com, SharedController). Away from
    # jokogames.com they are loaded from it.
    local = !Rails.env.production? || ENV["JOKO_LOCAL"] == "1"
    config.x.joko_shared = local ? "https://jokogames.com/shared" : "/shared"
  end
end
