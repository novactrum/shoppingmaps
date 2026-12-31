import XCTest
@testable import ShoppingMaps

final class ShoppingMapsTests: XCTestCase {
    func testLocalFallbackReturnsVillaRomanaMall() async throws {
        let service = URLSessionMallNetworkService(baseURL: nil)
        let malls = try await service.fetchAvailableMalls()

        XCTAssertFalse(malls.isEmpty)
        XCTAssertEqual(malls.first?.slug, "villa-romana-florianopolis")
        XCTAssertEqual(malls.first?.stateCode, "SC")
    }

    func testCheckMallVersionWithoutBaseURLReturnsDefaultVersion() async throws {
        let service = URLSessionMallNetworkService(baseURL: nil)
        let version = try await service.checkMallVersion(slug: "villa-romana-florianopolis")

        XCTAssertEqual(version, 1)
    }
}
