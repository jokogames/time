# The pages: each is drawn by its own module in app/javascript/pages, from what the browser keeps.
class PagesController < ApplicationController
  TOOLS = %w[clocks alarms timers calendar timeline dates].freeze

  def home; end
  TOOLS.each { |tool| define_method(tool) { } }
end
