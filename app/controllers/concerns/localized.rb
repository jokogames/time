# Picks the language of each request as the rest of jokogames.com does: the visitor's choice (the
# `locale` cookie set by the FR/EN switch of the header), then the browser's languages, then English.
module Localized
  extend ActiveSupport::Concern

  included do
    around_action :switch_locale
  end

  private
    def switch_locale(&action)
      I18n.with_locale(supported(cookies[:locale]) || browser_locale || I18n.default_locale, &action)
    end

    # Accept-Language lists languages with optional weights: "fr-FR,fr;q=0.9,en;q=0.8".
    def browser_locale
      request.headers["Accept-Language"].to_s.split(",")
        .map { |part| part.strip.split(";q=") }
        .sort_by.with_index { |(_, weight), i| [ -(weight || "1").to_f, i ] }
        .lazy.filter_map { |(tag, _)| supported(tag) }.first
    end

    def supported(tag)
      code = tag.to_s.downcase.split("-").first
      code.to_sym if I18n.available_locales.map(&:to_s).include?(code)
    end
end
