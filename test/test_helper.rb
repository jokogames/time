ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"

module ActiveSupport
  class TestCase
    # One process is enough for so few tests, and spares the machine.
    parallelize(workers: 1)
  end
end

# A jokogames.com of our own: answers JokoAccount's two requests, with a key of its own.
module FakeJoko
  KEY = OpenSSL::PKey::RSA.new(2048)

  def id_token(key: KEY, **claims)
    claims = { iss: JokoAccount.issuer, aud: JokoAccount::CLIENT_ID, sub: "42", preferred_username: "primo",
               exp: 1.hour.from_now.to_i }.merge(claims)
    JWT.encode(claims, key, "RS256", kid: "test")
  end

  def joko_keys = { "keys" => [ JWT::JWK.new(KEY, kid: "test").export.transform_keys(&:to_s) ] }

  # Runs the block with jokogames.com giving `token` for any code.
  def with_joko(token)
    original = JokoAccount.method(:request)
    JokoAccount.define_singleton_method(:request) { |_type, path, _form = nil| path == "/oauth/token" ? { "id_token" => token.call } : @test_keys }
    JokoAccount.instance_variable_set(:@test_keys, joko_keys)
    yield
  ensure
    JokoAccount.define_singleton_method(:request, original)
  end

  def sign_in(**claims)
    post login_path, params: { back: "/time/timeline" }
    query = Rack::Utils.parse_query(URI(response.location).query)
    with_joko(-> { id_token(nonce: query["nonce"], **claims) }) { get auth_callback_path, params: { code: "abc", state: query["state"] } }
    query
  end
end

class ActionDispatch::IntegrationTest
  include FakeJoko
  setup { host! "localhost" }
end
