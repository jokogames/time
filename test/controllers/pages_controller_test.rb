require "test_helper"

class PagesControllerTest < ActionDispatch::IntegrationTest
  test "every page answers in both languages, without a missing text" do
    %w[en fr].each do |locale|
      [ "/time", *PagesController::TOOLS.map { |tool| "/time/#{tool}" } ].each do |path|
        get path, headers: { "Accept-Language" => locale }
        assert_response :success, path
        assert_select "html[lang=#{locale}]"
        assert_no_match(/translation[_ ]missing/i, response.body, "#{path} in #{locale}")
      end
    end
  end

  test "the language is the cookie's, then the browser's, then English" do
    get "/time", headers: { "Accept-Language" => "de, en;q=0.5, fr;q=0.9" }
    assert_select "html[lang=fr]"
    get "/time", headers: { "Accept-Language" => "de" }
    assert_select "html[lang=en]"
    cookies[:locale] = "fr"
    get "/time", headers: { "Accept-Language" => "en" }
    assert_select "html[lang=fr]"
  end

  test "both languages have the same texts" do
    keys = ->(node, path = "") { node.is_a?(Hash) ? node.flat_map { |k, v| keys.(v, "#{path}.#{k}") } : [ path ] }
    texts = %w[en fr].to_h { |l| [ l, YAML.load_file(Rails.root.join("config/locales/#{l}.yml"))[l] ] }
    assert_equal keys.(texts["en"]).sort, keys.(texts["fr"]).sort
  end

  test "every text the JavaScript asks for exists" do
    texts = I18n.t("js", locale: :en)
    Dir[Rails.root.join("app/javascript/**/*.js")].each do |file|
      File.read(file).scan(/\bt\((?:[^()"`]*\? )?"([a-z_.]+)"/).flatten.each do |key|
        next if key.end_with?(".")
        assert texts.dig(*key.split(".").map(&:to_sym)), "#{key} (#{File.basename(file)})"
      end
    end
  end

  test "the clock tells the server's time" do
    get "/time/now"
    assert_in_delta Time.now.to_f * 1000, response.parsed_body["now"], 5000
    assert_equal "no-store", response.headers["Cache-Control"]
  end
end
