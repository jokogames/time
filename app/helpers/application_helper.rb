module ApplicationHelper
  SOUNDS = %w[bell beep marimba dawn].freeze
  COLORS = %w[pink cyan lime orange violet red].freeze
  CATEGORIES = %w[life family studies work home travel health hobby other].freeze
  ICONS = {
    "clocks" => "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.5 2",
    "alarms" => "M12 6a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 10v3l2 1.5M3 6l3-3M21 6l-3-3",
    "timers" => "M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9",
    "calendar" => "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    "timeline" => "M3 12h18M7 12V7M12 12v5M17 12V8M7 5v.01M12 19v.01M17 6v.01",
    "dates" => "M5 3h14v18H5zM8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"
  }.freeze

  def icon(tool)
    tag.svg(tag.path(d: ICONS.fetch(tool)), class: "icon", viewBox: "0 0 24 24", "aria-hidden": true)
  end

  # Monday first, as the JavaScript's weekdays: [1, "lun."] ... [7, "dim."]
  def weekday_names
    names = t("date.abbr_day_names")
    (1..7).map { |n| [ n, names[n % 7] ] }
  end

  def color_choice(name)
    tag.fieldset(class: "colors") do
      safe_join([ tag.legend(t("form.color")) ] + COLORS.map do |color|
        tag.label(title: t("colors.#{color}")) do
          radio_button_tag(name, color, color == "cyan", id: nil, "aria-label": t("colors.#{color}")) + tag.span(class: "swatch c-#{color}")
        end
      end)
    end
  end

  def sound_choice
    tag.label do
      safe_join([ t("form.sound"), tag.span(class: "row") do
        select_tag("sound", options_for_select(SOUNDS.map { |s| [ t("sounds.#{s}"), s ] }), id: nil) +
          tag.button(t("form.listen"), type: "button", class: "button ghost small", data: { listen: true })
      end ])
    end
  end
end
